import assert from "node:assert/strict";
import { omitUndefinedValues } from "../shared/objects.js";
import { readFile } from "node:fs/promises";
import test from "node:test";
import Fastify from "fastify";
import { Pool } from "pg";
import { permissionsForRole, type AuthRole, type RequestUser } from "./auth.js";
import {
  classifyDatabaseError,
  createPersistenceRuntime,
  createSqlitePersistenceRuntime,
  type PersistenceRuntime,
  type PostgresPersistenceOptions
} from "./db/runtime.js";
import { clearDomainData, importData } from "./routes/appData.js";
import { auditRoutes } from "./routes/audit.js";
import {
  buildPersonalCalendarFeed,
  calendarFeedStatus,
  isCalendarFeedProcessingLimitError,
  markCalendarFeedDelivered,
  resolveCalendarFeedToken,
  rotateCalendarFeedToken
} from "./services/calendarFeeds.js";
import { listCareConflicts, previewPlannedCareConflicts } from "./services/careConflicts.js";
import {
  getNotificationPreferences,
  retireOpenCareConfirmationRequests,
  updateNotificationPreferences
} from "./services/careConfirmations.js";
import { processCareConfirmationEmailDeliveries } from "./services/careConfirmationEmails.js";
import {
  applyContactRuleChange,
  previewContactRuleChange
} from "./services/contactRuleChanges.js";
import {
  previewContactRuleSync,
  syncContactRule,
  upsertContactRule,
  upsertContactRuleFromPattern
} from "./services/contactRules.js";
import {
  createPortableTransfer,
  dryRunPortableTransfer,
  exportDomainData,
  importPortableTransfer,
  listTransferActors
} from "./services/dataTransfer.js";
import { createEdgeCaseDemoData } from "./services/demoFixtures.js";
import {
  deleteExternalCalendarSource,
  ExternalCalendarError,
  importExternalCalendar,
  listExternalCalendarSources
} from "./services/externalCalendars.js";
import {
  claimCurrentScopedRecord,
  isCurrentRecordChangedError
} from "./services/domainPersistence.js";
import { acceptInvitation, createInvitation, listInvitations } from "./services/invitations.js";
import { invitationCareDataScope, membershipCareDataScope } from "./services/careDataScopes.js";
import {
  executeLegacyMigration,
  getLegacyDatabaseSummary,
  legacyMigrationCapabilities,
  previewLegacyMigration
} from "./services/legacyMigration.js";
import {
  listMembers,
  previewMemberAccess,
  updateMemberAccess,
  updateMemberRole
} from "./services/memberManagement.js";
import { createReportSnapshot } from "./services/reportSnapshots.js";
import {
  executePrivacyAction,
  parsePrivacyActionPreviewRequest,
  previewPrivacyAction
} from "./services/privacyActions.js";
import { currentPrivacyActionDataGeneration } from "./services/privacyActionState.js";
import { completeFirstUseSetup } from "./services/setupBootstrap.js";
import { findAuthenticatedUserBySubject, upsertAuthenticatedUser } from "./services/users.js";

const timestamp = "2026-07-01T08:00:00.000Z";
const postgresConfigured = Boolean(
  process.env.TEST_POSTGRES_HOST && process.env.TEST_POSTGRES_PASSWORD_FILE
);

function postgresOptions(): PostgresPersistenceOptions {
  return {
    driver: "postgres",
    host: process.env.TEST_POSTGRES_HOST ?? "127.0.0.1",
    port: Number(process.env.TEST_POSTGRES_PORT ?? 5432),
    database: process.env.TEST_POSTGRES_DATABASE ?? "betreuungskalender_test",
    user: process.env.TEST_POSTGRES_USER ?? "postgres",
    passwordFile: process.env.TEST_POSTGRES_PASSWORD_FILE ?? "",
    tlsMode: "disable"
  };
}

async function resetPostgresSchema(): Promise<void> {
  const options = postgresOptions();
  const password = (await readFile(options.passwordFile, "utf8")).trim();
  const admin = new Pool({
    host: options.host,
    port: options.port,
    database: options.database,
    user: options.user,
    password
  });
  try {
    await admin.query("DROP SCHEMA public CASCADE");
    await admin.query("CREATE SCHEMA public");
  } finally {
    await admin.end();
  }
}

async function sqliteRuntime(): Promise<PersistenceRuntime> {
  const runtime = createSqlitePersistenceRuntime(":memory:");
  await runtime.migrate();
  return runtime;
}

async function postgresRuntime(): Promise<PersistenceRuntime> {
  await resetPostgresSchema();
  const runtime = createPersistenceRuntime(postgresOptions());
  await runtime.migrate();
  return runtime;
}

function user(id: string, role: AuthRole): RequestUser {
  return {
    id,
    externalSubject: `subject-${id}`,
    email: `${id}@example.invalid`,
    displayName: id === "demo-fixture" ? "Demo Owner" : "Demo Member",
    groups: [],
    role,
    permissions: permissionsForRole(role)
  };
}

async function insertOwnerSetting(runtime: PersistenceRuntime, ownerId: string): Promise<void> {
  await runtime.query.insertInto("settings").values({
    key: "setup.ownerUserId",
    value_json: JSON.stringify(ownerId),
    created_by: ownerId,
    updated_by: ownerId,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).onConflict((conflict) => conflict.column("key").doUpdateSet({
    value_json: JSON.stringify(ownerId),
    updated_by: ownerId,
    updated_at: timestamp,
    deleted_at: null
  })).execute();
}

type DataRecord = Record<string, unknown>;

function recordId(record: DataRecord): string {
  return String(record.id ?? "");
}

function stableEntryId(record: DataRecord): string {
  const occurrenceKey = record.contactRuleOccurrenceKey;
  return typeof occurrenceKey === "string" && occurrenceKey
    ? `occurrence:${occurrenceKey}`
    : recordId(record);
}

function recordStrings(record: DataRecord, key: string): string[] {
  const value = record[key];
  return Array.isArray(value) ? value.map(String).sort() : [];
}

function recordCount(record: DataRecord, key: string): number {
  return Array.isArray(record[key]) ? record[key].length : 0;
}

function sortedIds(records: DataRecord[]): string[] {
  return records.map(recordId).sort();
}

async function domainSummary(runtime: PersistenceRuntime) {
  const data = await runtime.transaction(exportDomainData);
  return {
    children: data.children.map((child) => ({
      id: recordId(child),
      name: String(child.name ?? ""),
      birthMonth: Number(child.birthMonth),
      birthYear: Number(child.birthYear),
      color: String(child.color ?? "")
    })).sort((left, right) => left.id.localeCompare(right.id)),
    careParties: data.careParties.map((party) => ({
      id: recordId(party),
      name: String(party.name ?? ""),
      kind: String(party.kind ?? "")
    })).sort((left, right) => left.id.localeCompare(right.id)),
    entries: data.entries.map((entry) => ({
      id: stableEntryId(entry),
      startDateTime: String(entry.startDateTime ?? ""),
      endDateTime: String(entry.endDateTime ?? ""),
      status: String(entry.status ?? ""),
      childIds: recordStrings(entry, "childIds"),
      tripCount: recordCount(entry, "trips"),
      costCount: recordCount(entry, "costs"),
      overnight: Boolean(entry.overnight),
      holiday: Boolean(entry.holiday)
    })).sort((left, right) => left.id.localeCompare(right.id)),
    holidays: sortedIds(data.holidayPeriods),
    unavailable: sortedIds(data.unavailablePeriods),
    externalSources: sortedIds(data.externalCalendarSources),
    externalEvents: sortedIds(data.externalCalendarEvents),
    contactPatterns: sortedIds(data.contactPatterns),
    contactRules: sortedIds(data.contactRules),
    monthClosures: data.monthClosures.map((closing) => String(closing.monthKey ?? "")).sort(),
    settings: data.settings
  };
}

async function scopedMutationClaimSummary(runtime: PersistenceRuntime) {
  await runtime.query.insertInto("care_entries").values({
    id: "scoped-claim-entry",
    start_datetime: "2026-11-14T08:00:00.000Z",
    end_datetime: "2026-11-14T18:00:00.000Z",
    status: "planned",
    care_scope: "full_day",
    overnight: 0,
    holiday: 0,
    duration_minutes: 600,
    created_by: "scoped-claim-actor",
    updated_by: "scoped-claim-actor",
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  const changedAt = "2026-07-01T08:01:00.000Z";
  await runtime.query.updateTable("care_entries")
    .set({ updated_at: changedAt })
    .where("id", "=", "scoped-claim-entry")
    .execute();

  let staleCode = "none";
  try {
    await runtime.transaction((database) =>
      claimCurrentScopedRecord(database, "care_entries", "scoped-claim-entry", timestamp)
    );
  } catch (error) {
    if (!isCurrentRecordChangedError(error)) throw error;
    staleCode = error.code;
  }

  await assert.rejects(
    runtime.transaction(async (database) => {
      await claimCurrentScopedRecord(database, "care_entries", "scoped-claim-entry", changedAt);
      await database.updateTable("care_entries")
        .set({ notes: "must roll back" })
        .where("id", "=", "scoped-claim-entry")
        .execute();
      throw new Error("rollback fixture");
    }),
    /rollback fixture/
  );
  const row = await runtime.query.selectFrom("care_entries")
    .select(["updated_at", "notes"])
    .where("id", "=", "scoped-claim-entry")
    .executeTakeFirstOrThrow();
  return { staleCode, updatedAt: row.updated_at, notes: row.notes };
}

async function transferAuditSummary(runtime: PersistenceRuntime) {
  const data = await runtime.transaction(exportDomainData);
  return data.auditLog.map((entry) => ({
    objectType: String(entry.objectType ?? ""),
    objectId: String(entry.objectId ?? ""),
    field: String(entry.field ?? ""),
    oldValue: String(entry.oldValue ?? ""),
    newValue: String(entry.newValue ?? ""),
    action: String(entry.action ?? "")
  }));
}

function assertContainsAuditHistory(
  target: Awaited<ReturnType<typeof transferAuditSummary>>,
  source: Awaited<ReturnType<typeof transferAuditSummary>>
): void {
  const targetCounts = new Map<string, number>();
  for (const entry of target) {
    const key = JSON.stringify(entry);
    targetCounts.set(key, (targetCounts.get(key) ?? 0) + 1);
  }
  for (const entry of source) {
    const key = JSON.stringify(entry);
    const available = targetCounts.get(key) ?? 0;
    assert.equal(available > 0, true, `missing transferred audit record: ${key}`);
    targetCounts.set(key, available - 1);
  }
}

async function auditPaginationSummary(runtime: PersistenceRuntime) {
  const app = Fastify();
  app.decorate("persistence", runtime);
  await auditRoutes(app);
  try {
    const firstResponse = await app.inject({
      method: "GET",
      url: "/api/audit-log/page?limit=2"
    });
    assert.equal(firstResponse.statusCode, 200);
    const first = firstResponse.json<{
      items: Array<{ id: unknown; entityType: string; action: string; userDisplayName?: string }>;
      nextCursor?: string;
    }>();
    assert.ok(first.nextCursor);
    const secondResponse = await app.inject({
      method: "GET",
      url: `/api/audit-log/page?limit=2&cursor=${encodeURIComponent(first.nextCursor)}`
    });
    assert.equal(secondResponse.statusCode, 200);
    const second = secondResponse.json<{
      items: Array<{ id: unknown; entityType: string; action: string; userDisplayName?: string }>;
      nextCursor?: string;
    }>();
    return {
      first: first.items.map(({ id, entityType, action, userDisplayName }) => ({
        idType: typeof id,
        entityType,
        action,
        userDisplayName: userDisplayName ?? null
      })),
      second: second.items.map(({ id, entityType, action, userDisplayName }) => ({
        idType: typeof id,
        entityType,
        action,
        userDisplayName: userDisplayName ?? null
      })),
      hasFurtherPage: Boolean(second.nextCursor)
    };
  } finally {
    await app.close();
  }
}

async function runApplicationScenario(runtime: PersistenceRuntime) {
  const owner = user("demo-fixture", "admin");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  const strictBeforeSetup = await findAuthenticatedUserBySubject(owner.externalSubject, runtime.query);
  const compatibleBeforeSetup = await findAuthenticatedUserBySubject(
    owner.externalSubject,
    runtime.query,
    "legacy-pre-owner"
  );

  const setup = await completeFirstUseSetup(owner, {
    installationLabel: "Parity fixture",
    careParty: { name: "Primary fixture", kind: "father" },
    secondaryCareParty: { name: "Secondary fixture", kind: "mother" },
    primaryCareParty: "primary",
    defaultCareParty: "secondary",
    children: [
      { name: "Setup fixture", birthMonth: 2, birthYear: 2018, color: "#0d9488" }
    ]
  }, runtime, timestamp);
  const strictAfterSetup = await findAuthenticatedUserBySubject(owner.externalSubject, runtime.query);

  await runtime.transaction((database) => importData(createEdgeCaseDemoData(), owner.id, database));
  await runtime.transaction(async (database) => {
    await upsertContactRuleFromPattern({
      id: "demo-pattern-biweekly-weekend",
      name: "Alle 14 Tage Freitag bis Sonntag",
      startDate: "2026-07-10",
      fridayStartTime: "15:30",
      sundayEndTime: "16:00",
      childIds: ["demo-child-alpha", "demo-child-beta", "demo-child-gamma"],
      responsiblePartyId: "demo-party-primary",
      active: true,
      createdBy: owner.id,
      updatedBy: owner.id,
      createdAt: timestamp,
      updatedAt: timestamp
    }, database);
  });
  const syncPreview = await previewContactRuleSync("demo-pattern-biweekly-weekend", {
    startDate: "2026-07-10",
    endDate: "2026-08-31",
    now: "2026-09-01T00:00:00.000Z",
    database: runtime.query
  });
  const sync = await runtime.transaction((database) => syncContactRule(
    "demo-pattern-biweekly-weekend",
    {
      startDate: "2026-07-10",
      endDate: "2026-08-31",
      now: "2026-09-01T00:00:00.000Z",
      userEmail: owner.id,
      database,
      previewFingerprint: syncPreview.fingerprint,
      suppressPastConfirmations: true,
      strictWindow: true
    }
  ));

  const invited = user("invited-member", "parent");
  const createdInvitation = await createInvitation(omitUndefinedValues({
    role: "editor" as const,
    actorId: owner.id,
    emailHint: invited.email,
    token: "parity-invitation-token",
    timestamp: "2026-07-01T09:00:00.000Z",
    expiresAt: "2026-07-08T09:00:00.000Z",
    careDataScope: { type: "selected" as const, carePartyIds: ["demo-party-primary"] }
  }), runtime.query);
  const acceptedInvitation = await acceptInvitation(
    createdInvitation.token,
    invited,
    runtime,
    "2026-07-01T10:00:00.000Z"
  );
  await updateMemberRole(owner, invited.id, "scheduler", runtime, "2026-07-01T11:00:00.000Z");
  await updateMemberRole(owner, invited.id, "editor", runtime, "2026-07-01T12:00:00.000Z");
  const restrictedAccessPreview = await previewMemberAccess(
    owner,
    invited.id,
    "viewer",
    { type: "selected", carePartyIds: [] },
    runtime.query
  );
  const restrictedAccess = await updateMemberAccess(
    owner,
    invited.id,
    "viewer",
    { type: "selected", carePartyIds: [] },
    restrictedAccessPreview.fingerprint,
    runtime,
    "2026-07-01T12:15:00.000Z"
  );
  const restoredAccessPreview = await previewMemberAccess(
    owner,
    invited.id,
    "editor",
    { type: "selected", carePartyIds: ["demo-party-primary"] },
    runtime.query
  );
  const restoredAccess = await updateMemberAccess(
    owner,
    invited.id,
    "editor",
    { type: "selected", carePartyIds: ["demo-party-primary"] },
    restoredAccessPreview.fingerprint,
    runtime,
    "2026-07-01T12:30:00.000Z"
  );
  const acceptedUser = await findAuthenticatedUserBySubject(invited.externalSubject, runtime.query);
  const feed = await rotateCalendarFeedToken(invited.id, "all", runtime);
  const resolvedFeed = await resolveCalendarFeedToken(feed.token, runtime.query);
  const scopedFeedBody = resolvedFeed
    ? await buildPersonalCalendarFeed({ token: resolvedFeed, database: runtime.query })
    : "";
  if (resolvedFeed) {
    await markCalendarFeedDelivered(
      resolvedFeed.id,
      runtime.query,
      "2026-07-01T12:45:00.000Z"
    );
  }
  let feedLimitCode = "none";
  if (resolvedFeed) {
    try {
      await buildPersonalCalendarFeed({
        token: resolvedFeed,
        database: runtime.query,
        limits: { maximumEntries: 0 }
      });
    } catch (error) {
      if (!isCalendarFeedProcessingLimitError(error)) throw error;
      feedLimitCode = error.code;
    }
  }
  const notificationPreferences = await updateNotificationPreferences(runtime, invited.id, [{
    eventType: "care_confirmation_due",
    inAppEnabled: true,
    pushEnabled: false,
    emailEnabled: false
  }]);
  const storedPreferences = await getNotificationPreferences(runtime.query, invited.id);

  const conflictPreview = await previewPlannedCareConflicts({
    status: "planned",
    startDateTime: "2026-07-10T16:00:00.000Z",
    endDateTime: "2026-07-10T18:00:00.000Z",
    childIds: ["demo-child-alpha"]
  }, runtime.query);
  const conflicts = await listCareConflicts(runtime.query);
  const report = await createReportSnapshot({
    persistence: runtime,
    startDate: "2026-07-01",
    endDate: "2026-07-31",
    includeAuditHistory: true
  });
  const scopedReport = await createReportSnapshot({
    persistence: runtime,
    startDate: "2026-07-01",
    endDate: "2026-07-31",
    includeAuditHistory: false,
    carePartyIds: ["demo-party-primary"]
  });
  const auditPagination = await auditPaginationSummary(runtime);

  await runtime.query.insertInto("children").values({
    id: "soft-deleted-child",
    name: "Soft deleted fixture",
    birth_month: 1,
    birth_year: 2018,
    color: "#000000",
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: timestamp
  }).execute();

  let constraintKind = "none";
  try {
    await runtime.query.insertInto("children").values({
      id: "demo-child-alpha",
      name: "Duplicate fixture",
      birth_month: 1,
      birth_year: 2018,
      color: "#000000",
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null
    }).execute();
  } catch (error) {
    constraintKind = classifyDatabaseError(error).kind;
  }

  const childrenBeforeRollback = await runtime.query.selectFrom("children")
    .select(({ fn }) => fn.count<number>("id").as("count"))
    .where("deleted_at", "is", null)
    .executeTakeFirstOrThrow();
  await assert.rejects(runtime.transaction(async (database) => {
    await clearDomainData(database);
    throw new Error("simulated destructive-operation failure");
  }), /simulated destructive-operation failure/);
  const childrenAfterRollback = await runtime.query.selectFrom("children")
    .select(({ fn }) => fn.count<number>("id").as("count"))
    .where("deleted_at", "is", null)
    .executeTakeFirstOrThrow();

  const members = await listMembers(runtime.query, { includeLocalDevelopmentIdentity: false });
  const invitations = await listInvitations(runtime.query);
  const acceptedScope = await membershipCareDataScope(invited.id, runtime.query);
  const listedScope = await invitationCareDataScope(createdInvitation.invitation.id, runtime.query);
  const status = await calendarFeedStatus(invited.id, "all", runtime.query);
  const domain = await domainSummary(runtime);
  const integrity = await runtime.integrity();

  return {
    driver: runtime.driver,
    setup: {
      strictBeforeSetup: strictBeforeSetup?.workspaceAccess ?? false,
      compatibleBeforeSetup: compatibleBeforeSetup?.workspaceAccess ?? false,
      complete: setup.setup.complete,
      childCount: setup.created.childIds.length,
      hasPrimaryParty: Boolean(setup.created.primaryCarePartyId),
      hasDefaultParty: Boolean(setup.created.defaultCarePartyId),
      strictAfterSetup: strictAfterSetup?.workspaceAccess ?? false
    },
    ruleSync: {
      previewCreate: syncPreview.create,
      created: sync.created,
      updated: sync.updated,
      startDate: sync.startDate,
      endDate: sync.endDate
    },
    invitation: {
      role: acceptedInvitation.role,
      accepted: Boolean(acceptedInvitation.acceptedAt),
      listed: invitations.length,
      acceptedScope,
      listedScope,
      userWorkspaceRole: acceptedUser?.workspaceRole,
      userWorkspaceAccess: acceptedUser?.workspaceAccess
    },
    memberAccess: {
      restrictedRole: restrictedAccess.access.role,
      restrictedScope: restrictedAccess.access.careDataScope,
      lostCapabilities: restrictedAccessPreview.changes.lostCapabilities,
      restoredRole: restoredAccess.access.role,
      restoredScope: restoredAccess.access.careDataScope,
      gainedCapabilities: restoredAccessPreview.changes.gainedCapabilities
    },
    members: members.map(({ displayName, effectiveRole, membershipRole, owner: isOwner, workspaceAccess }) => ({
      displayName, effectiveRole, membershipRole, owner: isOwner, workspaceAccess
    })),
    feed: {
      active: status.active,
      state: status.state,
      scope: status.scope,
      lastUsedAt: status.lastUsedAt,
      resolved: resolvedFeed?.user_id === invited.id,
      limitCode: feedLimitCode,
      includesPrimary: scopedFeedBody.includes("demo-entry-short-contact@betreuungskalender"),
      includesGrandparent: scopedFeedBody.includes("demo-entry-holiday-full-day@betreuungskalender")
    },
    notifications: {
      updated: notificationPreferences.preferences.find(
        ({ eventType }) => eventType === "care_confirmation_due"
      )?.pushEnabled,
      stored: storedPreferences.preferences.find(
        ({ eventType }) => eventType === "care_confirmation_due"
      )?.pushEnabled
    },
    conflicts: {
      previewCount: conflictPreview.conflicts.length,
      storedCount: conflicts.length
    },
    report: {
      entryIds: report.data.entries.map((entry) => stableEntryId(entry as unknown as DataRecord)).sort(),
      holidayCount: report.data.holidayPeriods.length,
      unavailableCount: report.data.unavailablePeriods.length,
      auditActions: report.data.auditLog.map(({ action }) => action).sort(),
      auditActors: report.data.auditLog.map(({ userDisplayName }) => userDisplayName ?? null).sort(),
      scopedEntryIds: scopedReport.data.entries
        .map((entry) => stableEntryId(entry as unknown as DataRecord)).sort(),
      scopedCarePartyIds: scopedReport.data.careParties.map(({ id }) => id).sort(),
      scopedMonthClosureCount: scopedReport.data.monthClosures.length
    },
    auditPagination,
    rollback: {
      constraintKind,
      before: Number(childrenBeforeRollback.count),
      after: Number(childrenAfterRollback.count)
    },
    domain,
    softDeletedChildExported: domain.children.some(({ id }) => id === "soft-deleted-child"),
    integrity
  };
}

function withoutDriver<T extends { driver: string }>(result: T): Omit<T, "driver"> {
  const { driver: _driver, ...rest } = result;
  return rest;
}

async function prepareTransferSource(runtime: PersistenceRuntime): Promise<void> {
  await upsertAuthenticatedUser(user("demo-fixture", "admin"), runtime.query, timestamp);
  await insertOwnerSetting(runtime, "demo-fixture");
  await runtime.transaction((database) => importData(createEdgeCaseDemoData(), "demo-fixture", database));
}

async function setTransferTargetOwner(runtime: PersistenceRuntime): Promise<void> {
  const owner = user("target-owner", "admin");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  await insertOwnerSetting(runtime, owner.id);
}

async function privacyActionPreviewSummary(runtime: PersistenceRuntime) {
  const owner = user("privacy-owner", "admin");
  const target = user("privacy-target", "parent");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  await upsertAuthenticatedUser(target, runtime.query, timestamp);
  await insertOwnerSetting(runtime, owner.id);
  await runtime.query.insertInto("app_memberships").values({
    id: "privacy-membership",
    user_id: target.id,
    role: "editor",
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  const request = parsePrivacyActionPreviewRequest({
    subjectType: "user",
    subjectId: target.id,
    actions: [
      { category: "authentication_identity", action: "detach" },
      { category: "access", action: "revoke" },
      { category: "runtime_channels", action: "revoke" }
    ]
  });
  const preview = await previewPrivacyAction(request, owner.id, runtime.query);
  return {
    ...preview,
    categories: preview.categories.map((category) => ({
      ...category,
      availableActions: [...category.availableActions].sort()
    }))
  };
}

async function privacyActionExecutionSummary(runtime: PersistenceRuntime) {
  const owner = user("privacy-execution-owner", "admin");
  const target = user("privacy-execution-target", "parent");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  await upsertAuthenticatedUser(target, runtime.query, timestamp);
  await insertOwnerSetting(runtime, owner.id);
  await runtime.query.insertInto("app_memberships").values({
    id: "privacy-execution-membership",
    user_id: target.id,
    role: "editor",
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  await runtime.query.insertInto("calendar_feed_tokens").values({
    id: "privacy-execution-feed",
    user_id: target.id,
    token_hash: "privacy-execution-token-hash",
    created_at: timestamp,
    last_used_at: null,
    revoked_at: null,
    scope_type: "all",
    scope_party_id: null
  }).execute();
  const request = parsePrivacyActionPreviewRequest({
    subjectType: "user",
    subjectId: target.id,
    actions: [
      { category: "access", action: "revoke" },
      { category: "authentication_identity", action: "detach" },
      { category: "runtime_channels", action: "revoke" }
    ]
  });
  const preview = await previewPrivacyAction(request, owner.id, runtime.query);
  const result = await executePrivacyAction(
    { ...request, fingerprint: preview.fingerprint },
    owner.id,
    runtime,
    "2026-07-01T09:00:00.000Z"
  );
  const detached = await runtime.query.selectFrom("app_users")
    .select(["external_subject", "email", "role", "groups_json"])
    .where("id", "=", target.id).executeTakeFirstOrThrow();
  return {
    result: {
      status: result.status,
      actionCodes: result.actionCodes,
      affectedCounts: result.affectedCounts,
      externalFollowUpCodes: result.externalFollowUpCodes
    },
    detached: {
      subjectPrefix: detached.external_subject.split(":").slice(0, 3).join(":"),
      email: detached.email,
      role: detached.role,
      groups: detached.groups_json
    },
    activeMemberships: Number((await runtime.query.selectFrom("app_memberships")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .where("user_id", "=", target.id).where("deleted_at", "is", null)
      .executeTakeFirstOrThrow()).count),
    activeFeeds: Number((await runtime.query.selectFrom("calendar_feed_tokens")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .where("user_id", "=", target.id).where("revoked_at", "is", null)
      .executeTakeFirstOrThrow()).count)
  };
}

async function privacyActionGenerationSummary(runtime: PersistenceRuntime) {
  const owner = user("privacy-generation-owner", "admin");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  await insertOwnerSetting(runtime, owner.id);
  const insertChild = (database: typeof runtime.query) => database.insertInto("children").values({
    id: "privacy-generation-child",
    name: "Fictional generation child",
    birth_month: 4,
    birth_year: 2020,
    color: "#123456",
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  await insertChild(runtime.query);
  const request = parsePrivacyActionPreviewRequest({
    subjectType: "child",
    subjectId: "privacy-generation-child",
    actions: [{ category: "profile", action: "anonymize" }]
  });
  const firstPreview = await previewPrivacyAction(request, owner.id, runtime.query);
  const first = await executePrivacyAction(
    { ...request, fingerprint: firstPreview.fingerprint },
    owner.id,
    runtime,
    timestamp
  );
  await runtime.transaction(async (database) => {
    await clearDomainData(database);
    await insertChild(database);
  });
  const secondPreview = await previewPrivacyAction(request, owner.id, runtime.query);
  const second = await executePrivacyAction(
    { ...request, fingerprint: secondPreview.fingerprint },
    owner.id,
    runtime,
    "2026-07-01T09:01:00.000Z"
  );
  const generationBeforeRollback = await currentPrivacyActionDataGeneration(runtime.query);
  await assert.rejects(runtime.transaction(async (database) => {
    await clearDomainData(database);
    throw new Error("generation rollback fixture");
  }), /generation rollback fixture/);
  const repeated = await executePrivacyAction(
    { ...request, fingerprint: secondPreview.fingerprint },
    owner.id,
    runtime,
    "2026-07-01T09:02:00.000Z"
  );
  return {
    fingerprintsChanged: firstPreview.fingerprint !== secondPreview.fingerprint,
    actionIdsChanged: first.id !== second.id,
    generations: (await runtime.query.selectFrom("privacy_action_runs")
      .select("data_generation")
      .orderBy("data_generation")
      .execute()).map(({ data_generation }) => Number(data_generation)),
    generationBeforeRollback,
    generationAfterRollback: await currentPrivacyActionDataGeneration(runtime.query),
    repeatedSecondAction: repeated.id === second.id
  };
}

async function privacyAnonymizationSummary(runtime: PersistenceRuntime) {
  const owner = user("privacy-anonymization-owner", "admin");
  const target = user("privacy-anonymization-target", "parent");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  await upsertAuthenticatedUser(target, runtime.query, timestamp);
  await insertOwnerSetting(runtime, owner.id);
  await runtime.query.insertInto("app_memberships").values({
    id: "privacy-anonymization-membership",
    user_id: target.id,
    role: "editor",
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  await runtime.query.insertInto("data_transfer_runs").values({
    id: "privacy-anonymization-transfer",
    package_fingerprint: "privacy-anonymization-fingerprint",
    format_version: 1,
    source_version: "1.0.0",
    result: "imported",
    counts_json: "{}",
    warnings_json: "[]",
    created_by: owner.id,
    created_at: timestamp,
    imported_at: timestamp
  }).execute();
  await runtime.query.insertInto("data_transfer_actors").values({
    id: "privacy-anonymization-actor",
    transfer_run_id: "privacy-anonymization-transfer",
    source_ref: "private-source-ref",
    display_name: "Private historical actor",
    email_hint: "private@example.invalid",
    suggested_role: "editor",
    mapped_user_id: target.id,
    invitation_id: null,
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp
  }).execute();
  await runtime.query.insertInto("audit_log").values({
    timestamp,
    user_email: owner.id,
    entity_type: "app_member",
    entity_id: target.id,
    action: "updated",
    field_name: "display_name",
    old_value: '"Private historical actor"',
    new_value: '"Private target"',
    metadata_json: '{"email":"private@example.invalid"}',
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  await runtime.query.insertInto("children").values({
    id: "privacy-anonymization-child",
    name: "Private child",
    birth_month: 3,
    birth_year: 2018,
    color: "#0d9488",
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();

  const userRequest = parsePrivacyActionPreviewRequest({
    subjectType: "user",
    subjectId: target.id,
    actions: [
      { category: "access", action: "revoke" },
      { category: "authentication_identity", action: "anonymize" },
      { category: "historical_attribution", action: "anonymize" },
      { category: "runtime_channels", action: "revoke" },
      { category: "transfer_state", action: "anonymize" }
    ]
  });
  const userPreview = await previewPrivacyAction(userRequest, owner.id, runtime.query);
  await executePrivacyAction(
    { ...userRequest, fingerprint: userPreview.fingerprint }, owner.id, runtime, timestamp
  );
  const childRequest = parsePrivacyActionPreviewRequest({
    subjectType: "child",
    subjectId: "privacy-anonymization-child",
    actions: [{ category: "profile", action: "anonymize" }]
  });
  const childPreview = await previewPrivacyAction(childRequest, owner.id, runtime.query);
  await executePrivacyAction(
    { ...childRequest, fingerprint: childPreview.fingerprint }, owner.id, runtime, timestamp
  );

  const [anonymizedUser, actor, child, audit] = await Promise.all([
    runtime.query.selectFrom("app_users").select(["display_name", "email", "external_subject"])
      .where("id", "=", target.id).executeTakeFirstOrThrow(),
    runtime.query.selectFrom("data_transfer_actors")
      .select(["source_ref", "display_name", "email_hint", "mapped_user_id"])
      .where("id", "=", "privacy-anonymization-actor").executeTakeFirstOrThrow(),
    runtime.query.selectFrom("children").select(["name", "birth_month", "birth_year"])
      .where("id", "=", "privacy-anonymization-child").executeTakeFirstOrThrow(),
    runtime.query.selectFrom("audit_log").select(["old_value", "new_value", "metadata_json"])
      .where("entity_type", "=", "app_member").where("entity_id", "=", target.id)
      .executeTakeFirstOrThrow()
  ]);
  return {
    user: {
      displayName: anonymizedUser.display_name,
      email: anonymizedUser.email,
      detached: anonymizedUser.external_subject.startsWith("urn:betreuungskalender:detached:")
    },
    actor: {
      sourceRef: actor.source_ref,
      displayName: actor.display_name,
      emailHint: actor.email_hint,
      mappedUserId: actor.mapped_user_id
    },
    child,
    audit
  };
}

async function privacyDomainErasureSummary(runtime: PersistenceRuntime) {
  const owner = user("privacy-erasure-owner", "admin");
  await upsertAuthenticatedUser(owner, runtime.query, timestamp);
  await insertOwnerSetting(runtime, owner.id);
  await runtime.query.insertInto("children").values([
    {
      id: "privacy-erasure-child",
      name: "Fictional selected child",
      birth_month: 3,
      birth_year: 2018,
      color: "#0d9488",
      created_by: owner.id,
      updated_by: owner.id,
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null
    },
    {
      id: "privacy-erasure-retained-child",
      name: "Fictional retained child",
      birth_month: 4,
      birth_year: 2019,
      color: "#2563eb",
      created_by: owner.id,
      updated_by: owner.id,
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null
    }
  ]).execute();
  await runtime.query.insertInto("care_entries").values({
    id: "privacy-erasure-shared-entry",
    start_datetime: "2026-03-01T10:00:00.000Z",
    end_datetime: "2026-03-01T12:00:00.000Z",
    status: "completed",
    care_scope: "full_day",
    cancellation_reason: null,
    confirmation_note: null,
    confirmed_at: null,
    confirmed_by: null,
    overnight: 0,
    school_handover: 0,
    holiday: 0,
    weekend: 0,
    additional_care: 0,
    location: null,
    handover_from: null,
    handover_to: null,
    notes: null,
    evidence_reference: null,
    has_evidence: 0,
    duration_minutes: 120,
    is_contact_time: 0,
    created_by: owner.id,
    updated_by: owner.id,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null,
    generated_by_pattern_id: null,
    rule_occurrence_date: null,
    custom_location: null,
    contact_rule_id: null,
    contact_rule_segment_id: null,
    contact_rule_occurrence_key: null,
    responsible_party_id: null,
    contact_rule_sync_state: null,
    actual_start_datetime: null,
    actual_end_datetime: null,
    actual_responsible_party_id: null,
    planned_start_datetime: null,
    planned_end_datetime: null,
    deviation_type: null,
    deviation_note: null,
    confirmation_suppressed: 0
  }).execute();
  await runtime.query.insertInto("care_entry_children").values([
    {
      care_entry_id: "privacy-erasure-shared-entry",
      child_id: "privacy-erasure-child",
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null
    },
    {
      care_entry_id: "privacy-erasure-shared-entry",
      child_id: "privacy-erasure-retained-child",
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null
    }
  ]).execute();
  const request = parsePrivacyActionPreviewRequest({
    subjectType: "child",
    subjectId: "privacy-erasure-child",
    actions: [
      { category: "domain_records", action: "delete" },
      { category: "domain_relationships", action: "delete" },
      { category: "profile", action: "delete" }
    ]
  });
  const preview = await previewPrivacyAction(request, owner.id, runtime.query);
  const result = await executePrivacyAction(
    { ...request, fingerprint: preview.fingerprint }, owner.id, runtime, timestamp
  );
  return {
    result: {
      status: result.status,
      actionCodes: result.actionCodes,
      affectedCounts: result.affectedCounts
    },
    selectedChildren: Number((await runtime.query.selectFrom("children")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .where("id", "=", "privacy-erasure-child").executeTakeFirstOrThrow()).count),
    retainedEntries: Number((await runtime.query.selectFrom("care_entries")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .where("id", "=", "privacy-erasure-shared-entry").executeTakeFirstOrThrow()).count),
    retainedLinks: (await runtime.query.selectFrom("care_entry_children").select("child_id")
      .where("care_entry_id", "=", "privacy-erasure-shared-entry")
      .orderBy("child_id").execute()).map((row) => row.child_id)
  };
}

async function transferBetween(source: PersistenceRuntime, target: PersistenceRuntime) {
  await prepareTransferSource(source);
  await setTransferTargetOwner(target);
  const packageData = await createPortableTransfer(source);
  const before = await domainSummary(target);
  const dryRun = await dryRunPortableTransfer(packageData, target);
  assert.deepEqual(await domainSummary(target), before, "dry run must not mutate the target");
  assert.equal(dryRun.result, "ready");
  assert.deepEqual(dryRun.skippedRuntimeCodes, [
    "identity",
    "sessions",
    "feeds_push",
    "credentials",
    "external_urls"
  ]);

  await assert.rejects(importPortableTransfer({
    package: packageData,
    fingerprint: "0".repeat(64),
    dryRunReceipt: dryRun.dryRunReceipt!,
    confirmWarnings: false,
    actorId: "target-owner"
  }, target), /differs from the tested package/);
  await assert.rejects(importPortableTransfer({
    package: packageData,
    fingerprint: dryRun.fingerprint,
    dryRunReceipt: "stale-dry-run-receipt",
    confirmWarnings: false,
    actorId: "target-owner"
  }, target), /current successful dry run/);
  const tampered = structuredClone(packageData);
  tampered.data.children[0]!.name = "Tampered fixture";
  await assert.rejects(dryRunPortableTransfer(tampered, target), /checksum is invalid/);
  const invalidReferences = createEdgeCaseDemoData();
  invalidReferences.entries[0]!.childIds = ["missing-child"];
  assert.equal((await dryRunPortableTransfer(invalidReferences, target)).result, "blocked");
  assert.deepEqual(await domainSummary(target), before, "rejected packages must not mutate the target");

  await importPortableTransfer({
    package: packageData,
    fingerprint: dryRun.fingerprint,
    dryRunReceipt: dryRun.dryRunReceipt!,
    confirmWarnings: false,
    actorId: "target-owner"
  }, target);
  const ownerSetting = await target.query.selectFrom("settings")
    .select("value_json")
    .where("key", "=", "setup.ownerUserId")
    .executeTakeFirstOrThrow();
  const actors = await listTransferActors(target.query);
  return {
    source: await domainSummary(source),
    target: await domainSummary(target),
    sourceAudit: await transferAuditSummary(source),
    targetAudit: await transferAuditSummary(target),
    owner: JSON.parse(ownerSetting.value_json) as unknown,
    actorCount: actors.length,
    actorsUnmapped: actors.every((actor) => !actor.mappedUserId),
    integrity: await target.integrity()
  };
}

async function runLegacyAdditiveMigration(runtime: PersistenceRuntime) {
  const source = createEdgeCaseDemoData();
  const data = {
    ...source,
    entries: [],
    holidayPeriods: [],
    unavailablePeriods: [],
    contactPatterns: [],
    monthClosures: [],
    settings: {}
  };
  const preview = await previewLegacyMigration(
    data,
    "migration-fixture@example.invalid",
    "legacy-parity-fixture",
    runtime.query
  );
  const report = await executeLegacyMigration({
    data,
    mode: "add",
    duplicatePolicy: "skip",
    fingerprint: "legacy-parity-fixture",
    userEmail: "migration-fixture@example.invalid"
  }, runtime);
  return {
    capabilities: legacyMigrationCapabilities(runtime.driver),
    previewCounts: preview.counts,
    imported: report.imported,
    database: await getLegacyDatabaseSummary(runtime.query)
  };
}

async function confirmationRetirementSummary(runtime: PersistenceRuntime) {
  const actor = user("confirmation-parity-user", "admin");
  await upsertAuthenticatedUser(actor, runtime.query, timestamp);
  await runtime.query.insertInto("care_entries").values({
    id: "confirmation-parity-entry",
    start_datetime: "2026-07-02T16:00:00.000Z",
    end_datetime: "2026-07-02T18:00:00.000Z",
    status: "planned",
    care_scope: "hourly",
    overnight: 0,
    school_handover: 0,
    holiday: 0,
    weekend: 0,
    additional_care: 0,
    duration_minutes: 120,
    is_contact_time: 0,
    created_by: actor.id,
    updated_by: actor.id,
    created_at: timestamp,
    updated_at: timestamp
  }).execute();
  await runtime.query.insertInto("care_confirmation_requests").values({
    id: "confirmation-parity-request",
    care_entry_id: "confirmation-parity-entry",
    user_id: actor.id,
    due_at: "2026-07-03T08:00:00.000Z",
    sent_at: null,
    answered_at: null,
    status: "snoozed",
    reminder_count: 1,
    next_reminder_at: "2026-07-03T12:00:00.000Z",
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();

  await runtime.transaction(async (database) => {
    await database.updateTable("care_entries").set({
      status: "completed",
      confirmed_at: timestamp,
      confirmed_by: actor.id,
      updated_by: actor.id,
      updated_at: timestamp
    }).where("id", "=", "confirmation-parity-entry").execute();
    await retireOpenCareConfirmationRequests(database, "confirmation-parity-entry", timestamp);
  });

  const [entry, request] = await Promise.all([
    runtime.query.selectFrom("care_entries")
      .select(["status", "confirmed_at", "confirmed_by"])
      .where("id", "=", "confirmation-parity-entry")
      .executeTakeFirstOrThrow(),
    runtime.query.selectFrom("care_confirmation_requests")
      .select(["status", "deleted_at"])
      .where("id", "=", "confirmation-parity-request")
      .executeTakeFirstOrThrow()
  ]);
  return {
    entryStatus: entry.status,
    confirmed: entry.confirmed_at === timestamp && entry.confirmed_by === actor.id,
    requestStatus: request.status,
    retired: request.deleted_at === timestamp
  };
}

async function confirmationEmailDeliverySummary(runtime: PersistenceRuntime) {
  const actor = user("confirmation-email-parity-user", "admin");
  await upsertAuthenticatedUser(actor, runtime.query, timestamp);
  await completeFirstUseSetup(actor, {
    careParty: { name: "Email parity care", kind: "other" },
    defaultCareParty: "primary",
    children: []
  }, runtime, timestamp);
  await runtime.query.insertInto("care_entries").values({
    id: "confirmation-email-parity-entry",
    start_datetime: "2026-07-02T16:00:00.000Z",
    end_datetime: "2026-07-02T18:00:00.000Z",
    status: "planned",
    care_scope: "hourly",
    overnight: 0,
    school_handover: 0,
    holiday: 0,
    weekend: 0,
    additional_care: 0,
    duration_minutes: 120,
    is_contact_time: 0,
    created_by: actor.id,
    updated_by: actor.id,
    created_at: timestamp,
    updated_at: timestamp
  }).execute();
  await runtime.query.insertInto("care_confirmation_requests").values({
    id: "confirmation-email-parity-request",
    care_entry_id: "confirmation-email-parity-entry",
    user_id: actor.id,
    due_at: "2026-07-03T08:00:00.000Z",
    sent_at: null,
    answered_at: null,
    status: "open",
    reminder_count: 0,
    next_reminder_at: null,
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  await updateNotificationPreferences(runtime, actor.id, [{
    eventType: "care_confirmation_due",
    inAppEnabled: true,
    pushEnabled: false,
    emailEnabled: true
  }], { emailAvailable: true });
  const batches: string[][] = [];
  const result = await processCareConfirmationEmailDeliveries(
    runtime,
    new Date("2026-07-03T08:05:00.000Z"),
    async (batch) => {
      batches.push([...batch.requestIds]);
      return true;
    }
  );
  const state = await runtime.query
    .selectFrom("care_confirmation_email_deliveries")
    .select(["event_type", "status", "attempt_count", "sent_at", "error_code"])
    .executeTakeFirstOrThrow();
  return {
    result,
    batchSizes: batches.map((batch) => batch.length),
    state: {
      eventType: state.event_type,
      status: state.status,
      attemptCount: state.attempt_count,
      sent: Boolean(state.sent_at),
      errorCode: state.error_code
    }
  };
}

async function recurringCareChangeSummary(runtime: PersistenceRuntime) {
  const monthKey = "2026-07";
  await runtime.query.insertInto("monthly_closings").values({
    id: "recurring-parity-closing",
    month_key: monthKey,
    summary_json: "{}",
    closed_by: "parity-test",
    updated_by: "parity-test",
    created_at: timestamp,
    updated_at: timestamp,
    deleted_at: null
  }).execute();
  const changedAt = async () => (await runtime.query.selectFrom("monthly_closings")
    .select("changed_after_close_at").where("month_key", "=", monthKey)
    .where("deleted_at", "is", null).executeTakeFirstOrThrow()).changed_after_close_at;
  const resetMarker = async () => {
    await runtime.query.updateTable("monthly_closings").set({ changed_after_close_at: null })
      .where("month_key", "=", monthKey).execute();
  };
  const summaries = [];
  for (const scope of ["occurrence", "series", "following"] as const) {
    await resetMarker();
    const childId = `change-parity-child-${scope}`;
    const ruleId = `change-parity-rule-${scope}`;
    await runtime.query.insertInto("children").values({
      id: childId,
      name: `Recurring care parity ${scope}`,
      birth_month: 1,
      birth_year: 2018,
      color: "#0d9488",
      created_at: timestamp,
      updated_at: timestamp,
      deleted_at: null
    }).execute();
    await runtime.transaction((database) => upsertContactRule({
      id: ruleId,
      rule: {
        name: `Recurring care parity ${scope}`,
        startDate: "2026-07-03",
        endDate: "2026-07-31",
        timezone: "Europe/Berlin",
        recurrence: { kind: "weekly", intervalWeeks: 1, weekdays: ["FR"] },
        segments: [{
          id: "visit",
          startDayOffset: 0,
          startTime: "16:00",
          endDayOffset: 0,
          endTime: "18:00"
        }],
        syncHorizonMonths: 12,
        childIds: [childId],
        active: true
      },
      createdBy: "parity-test",
      updatedBy: "parity-test",
      createdAt: timestamp,
      updatedAt: timestamp,
      database
    }));
    const sync = () => runtime.transaction((database) => syncContactRule(ruleId, {
      database,
      userEmail: "parity-test",
      now: timestamp,
      startDate: "2026-07-03",
      endDate: "2026-07-31"
    }));
    await sync();
    assert.equal(await changedAt(), timestamp);
    await resetMarker();
    await sync();
    assert.equal(await changedAt(), null);
    const selected = await runtime.query.selectFrom("care_entries")
      .select(["id", "start_datetime", "end_datetime"])
      .where("contact_rule_id", "=", ruleId)
      .where("rule_occurrence_date", "=", scope === "occurrence" ? "2026-07-10" : "2026-07-17")
      .executeTakeFirstOrThrow();
    const request = scope === "occurrence"
      ? {
          selectedEntryId: selected.id,
          scope,
          proposedEntry: {
            startDateTime: "2026-07-10T17:00",
            endDateTime: "2026-07-10T19:00",
            childIds: [childId]
          }
        }
      : {
          selectedEntryId: selected.id,
          scope,
          proposedRule: {
            name: `Changed recurring care parity ${scope}`,
            startDate: scope === "following" ? "2026-07-17" : "2026-07-03",
            endDate: "2026-07-31",
            timezone: "Europe/Berlin" as const,
            recurrence: {
              kind: "weekly" as const,
              intervalWeeks: scope === "series" ? 2 : 1,
              weekdays: ["FR" as const]
            },
            segments: [{
              id: "visit",
              startDayOffset: 0,
              startTime: "18:00",
              endDayOffset: 0,
              endTime: "20:00"
            }],
            syncHorizonMonths: 12,
            childIds: [childId],
            active: true
          }
        };
    const preview = await previewContactRuleChange(ruleId, request, runtime.query, timestamp);
    const apply = (database: Parameters<typeof applyContactRuleChange>[0]["database"]) => applyContactRuleChange({
      ruleId,
      request: { ...request, previewFingerprint: preview.fingerprint },
      userEmail: "parity-test",
      database,
      now: timestamp
    });
    if (scope === "occurrence") {
      await assert.rejects(runtime.transaction(async (database) => {
        await apply(database);
        throw new Error("parity rollback");
      }), /parity rollback/);
      assert.equal(await changedAt(), null);
    }
    await runtime.transaction(apply);
    assert.equal(await changedAt(), timestamp);
    const ruleRows = await runtime.query.selectFrom("contact_rules")
      .select(["id", "start_date", "end_date", "active"])
      .where((expression) => expression.or([
        expression("id", "=", ruleId),
        expression("name", "=", `Changed recurring care parity ${scope}`)
      ]))
      .where("deleted_at", "is", null)
      .orderBy("start_date")
      .execute();
    const ruleIds = ruleRows.map(({ id }) => id);
    const entries = await runtime.query.selectFrom("care_entries")
      .select([
        "rule_occurrence_date", "start_datetime", "end_datetime",
        "contact_rule_sync_state", "status"
      ])
      .where("contact_rule_id", "in", ruleIds)
      .where("deleted_at", "is", null)
      .orderBy("start_datetime")
      .execute();
    const auditScopes = (await runtime.query.selectFrom("audit_log")
      .select("metadata_json")
      .where("metadata_json", "is not", null)
      .execute())
      .flatMap(({ metadata_json }) => {
        const metadata = JSON.parse(metadata_json ?? "{}") as { recurringCareChangeScope?: string };
        return metadata.recurringCareChangeScope === scope ? [scope] : [];
      });
    summaries.push({
      scope,
      preview: {
        affected: preview.affected,
        created: preview.created,
        retired: preview.retired,
        preserved: preview.preserved,
        conflicts: preview.conflicts
      },
      rules: ruleRows.map(({ id: _id, ...rule }) => rule),
      entries,
      auditCount: auditScopes.length
    });
  }
  return summaries;
}

function assertRecurringCareChangeSummary(
  summary: Awaited<ReturnType<typeof recurringCareChangeSummary>>
) {
  assert.deepEqual(summary.map(({ scope, entries, auditCount }) => ({
    scope,
    starts: entries.map(({ start_datetime }) => start_datetime),
    auditCount
  })), [
    {
      scope: "occurrence",
      starts: [
        "2026-07-03T16:00", "2026-07-10T17:00", "2026-07-17T16:00",
        "2026-07-24T16:00", "2026-07-31T16:00"
      ],
      auditCount: 1
    },
    {
      scope: "series",
      starts: ["2026-07-03T18:00", "2026-07-17T18:00", "2026-07-31T18:00"],
      auditCount: 3
    },
    {
      scope: "following",
      starts: [
        "2026-07-03T16:00", "2026-07-10T16:00", "2026-07-17T18:00",
        "2026-07-24T18:00", "2026-07-31T18:00"
      ],
      auditCount: 5
    }
  ]);
}

test("SQLite exercises the complete application parity scenario", async () => {
  const runtime = await sqliteRuntime();
  try {
    const result = await runApplicationScenario(runtime);
    assert.equal(result.setup.strictBeforeSetup, false);
    assert.equal(result.setup.compatibleBeforeSetup, true);
    assert.equal(result.setup.strictAfterSetup, true);
    assert.equal(result.invitation.userWorkspaceRole, "editor");
    assert.equal(result.feed.resolved, true);
    assert.equal(result.feed.state, "active");
    assert.equal(result.feed.lastUsedAt, "2026-07-01T12:45:00.000Z");
    assert.equal(result.rollback.constraintKind, "constraint");
    assert.equal(result.rollback.after, result.rollback.before);
    assert.equal(result.softDeletedChildExported, false);
    assert.equal(result.auditPagination.first.every(({ idType }) => idType === "number"), true);
    assert.equal(result.integrity.valid, true);
  } finally {
    await runtime.close();
  }
});

test("PostgreSQL produces the same application results as SQLite", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      runApplicationScenario(sqlite),
      runApplicationScenario(postgres)
    ]);
    assert.deepEqual(withoutDriver(postgresResult), withoutDriver(sqliteResult));
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("privacy action generation binding remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      privacyActionGenerationSummary(sqlite),
      privacyActionGenerationSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.deepEqual(sqliteResult, {
      fingerprintsChanged: true,
      actionIdsChanged: true,
      generations: [0, 1],
      generationBeforeRollback: 1,
      generationAfterRollback: 1,
      repeatedSecondAction: true
    });
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("care-confirmation retirement remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      confirmationRetirementSummary(sqlite),
      confirmationRetirementSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.deepEqual(sqliteResult, {
      entryStatus: "completed",
      confirmed: true,
      requestStatus: "snoozed",
      retired: true
    });
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("privacy action previews remain equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      privacyActionPreviewSummary(sqlite),
      privacyActionPreviewSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.equal(sqliteResult.result, "ready");
    assert.equal(sqliteResult.categories.find(({ code }) => code === "access")?.count, 1);
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("privacy access revocation remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      privacyActionExecutionSummary(sqlite),
      privacyActionExecutionSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.deepEqual(sqliteResult.detached, {
      subjectPrefix: "urn:betreuungskalender:detached",
      email: null,
      role: "readonly",
      groups: "[]"
    });
    assert.equal(sqliteResult.activeMemberships, 0);
    assert.equal(sqliteResult.activeFeeds, 0);
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("privacy anonymization remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      privacyAnonymizationSummary(sqlite),
      privacyAnonymizationSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.equal(sqliteResult.user.email, null);
    assert.equal(sqliteResult.user.detached, true);
    assert.equal(sqliteResult.actor.emailHint, null);
    assert.equal(sqliteResult.actor.mappedUserId, null);
    assert.equal(sqliteResult.child.birth_month, null);
    assert.equal(sqliteResult.child.birth_year, null);
    assert.deepEqual(sqliteResult.audit, {
      old_value: null,
      new_value: null,
      metadata_json: null
    });
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("privacy domain erasure remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      privacyDomainErasureSummary(sqlite),
      privacyDomainErasureSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.equal(sqliteResult.selectedChildren, 0);
    assert.equal(sqliteResult.retainedEntries, 1);
    assert.deepEqual(sqliteResult.retainedLinks, ["privacy-erasure-retained-child"]);
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("care-confirmation email delivery state remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      confirmationEmailDeliverySummary(sqlite),
      confirmationEmailDeliverySummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assert.deepEqual(sqliteResult, {
      result: { batchesAttempted: 1, batchesSent: 1, occurrencesSent: 1 },
      batchSizes: [1],
      state: {
        eventType: "care_confirmation_due",
        status: "sent",
        attemptCount: 1,
        sent: true,
        errorCode: null
      }
    });
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("scoped mutation claims reject stale state and roll back on SQLite", async () => {
  const sqlite = await sqliteRuntime();
  try {
    assert.deepEqual(await scopedMutationClaimSummary(sqlite), {
      staleCode: "record_changed",
      updatedAt: "2026-07-01T08:01:00.000Z",
      notes: null
    });
  } finally {
    await sqlite.close();
  }
});

test("scoped mutation claims remain equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      scopedMutationClaimSummary(sqlite),
      scopedMutationClaimSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("recurring-care changes preserve expected occurrences and audit scopes on SQLite", async () => {
  const sqlite = await sqliteRuntime();
  try {
    assertRecurringCareChangeSummary(await recurringCareChangeSummary(sqlite));
  } finally {
    await sqlite.close();
  }
});

test("recurring-care changes remain equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      recurringCareChangeSummary(sqlite),
      recurringCareChangeSummary(postgres)
    ]);
    assert.deepEqual(postgresResult, sqliteResult);
    assertRecurringCareChangeSummary(sqliteResult);
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("legacy additive migration remains equivalent on SQLite and PostgreSQL", {
  skip: !postgresConfigured
}, async () => {
  const sqlite = await sqliteRuntime();
  const postgres = await postgresRuntime();
  try {
    const [sqliteResult, postgresResult] = await Promise.all([
      runLegacyAdditiveMigration(sqlite),
      runLegacyAdditiveMigration(postgres)
    ]);
    assert.equal(sqliteResult.capabilities.replaceAfterBackup, true);
    assert.equal(postgresResult.capabilities.replaceAfterBackup, false);
    assert.deepEqual(postgresResult.previewCounts, sqliteResult.previewCounts);
    assert.deepEqual(postgresResult.imported, sqliteResult.imported);
    assert.deepEqual(postgresResult.database, sqliteResult.database);
  } finally {
    await Promise.all([sqlite.close(), postgres.close()]);
  }
});

test("PostgreSQL first-use completion commits exactly one concurrent owner", {
  skip: !postgresConfigured
}, async () => {
  const first = await postgresRuntime();
  const second = createPersistenceRuntime(postgresOptions());
  try {
    const input = {
      careParty: { name: "Primary fixture", kind: "other" as const },
      defaultCareParty: "primary" as const,
      children: []
    };
    const outcomes = await Promise.allSettled([
      completeFirstUseSetup(user("first-owner", "admin"), input, first, timestamp),
      completeFirstUseSetup(user("second-owner", "admin"), input, second, timestamp)
    ]);

    assert.equal(outcomes.filter(({ status }) => status === "fulfilled").length, 1);
    assert.equal(outcomes.filter(({ status }) => status === "rejected").length, 1);
    const ownerRow = await first.query.selectFrom("settings")
      .select("value_json")
      .where("key", "=", "setup.ownerUserId")
      .where("deleted_at", "is", null)
      .executeTakeFirstOrThrow();
    const owner = JSON.parse(ownerRow.value_json) as unknown;
    assert.ok(owner === "first-owner" || owner === "second-owner");
    assert.equal(Number((await first.query.selectFrom("care_parties")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .executeTakeFirstOrThrow()).count), 1);
    assert.equal(Number((await first.query.selectFrom("app_memberships")
      .select(({ fn }) => fn.count<number>("id").as("count"))
      .where("deleted_at", "is", null)
      .executeTakeFirstOrThrow()).count), 1);
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
});

async function assertExternalCalendarCapacity(runtime: PersistenceRuntime, concurrent = runtime): Promise<void> {
  const input = (count: number, name = "Synthetic overlay") => ({
    name,
    color: "#087f7b",
    sourceType: "overlay" as const,
    content: [
      "BEGIN:VCALENDAR", "VERSION:2.0",
      ...Array.from({ length: count }, (_, index) => [
        "BEGIN:VEVENT", `UID:fixture-${index}`, "DTSTART:20260701T090000Z",
        "DTEND:20260701T100000Z", "SUMMARY:Fictional event", "END:VEVENT"
      ].join("\r\n")),
      "END:VCALENDAR", ""
    ].join("\r\n")
  });
  const limitError = (error: unknown) =>
    error instanceof ExternalCalendarError && error.code === "external_calendar_limit";
  const eventCount = async () => Number((await runtime.query.selectFrom("external_calendar_events")
    .select(({ fn }) => fn.countAll<number>().as("count")).executeTakeFirstOrThrow()).count);
  const first = await importExternalCalendar(runtime, input(1999));
  for (let i = 0; i < 4; i++) await importExternalCalendar(runtime, input(2000));
  await runtime.query.updateTable("external_calendar_sources").set({ visible: 0 })
    .where("id", "=", first.source.id).execute();
  assert.equal(await eventCount(), 9999);

  const imports = await Promise.allSettled([
    importExternalCalendar(runtime, input(1)),
    importExternalCalendar(concurrent, input(1))
  ]);
  assert.equal(imports.filter((result) => result.status === "fulfilled").length, 1);
  assert.ok(imports.some((result) => result.status === "rejected" && limitError(result.reason)));
  assert.equal(await eventCount(), 10000);
  await assert.rejects(importExternalCalendar(runtime, input(2000, "Rejected replacement"), first.source.id), limitError);
  assert.equal((await listExternalCalendarSources(runtime.query)).find(({ id }) => id === first.source.id)?.name, first.source.name);
  assert.equal(await eventCount(), 10000);
  await importExternalCalendar(runtime, input(1999, "Accepted replacement"), first.source.id);
  assert.equal(await eventCount(), 10000);

  const sources = await listExternalCalendarSources(runtime.query);
  for (let i = sources.length; i < 19; i++) await importExternalCalendar(runtime, input(0));
  const finalSlots = await Promise.allSettled([
    importExternalCalendar(runtime, input(0)),
    importExternalCalendar(concurrent, input(0))
  ]);
  assert.equal(finalSlots.filter((result) => result.status === "fulfilled").length, 1);
  assert.ok(finalSlots.some((result) => result.status === "rejected" && limitError(result.reason)));
  assert.equal((await listExternalCalendarSources(runtime.query)).length, 20);
  await assert.rejects(importExternalCalendar(runtime, input(0)), limitError);
  const legacySource = await runtime.query.selectFrom("external_calendar_sources").selectAll()
    .where("id", "=", first.source.id).executeTakeFirstOrThrow();
  await runtime.query.insertInto("external_calendar_sources")
    .values({ ...legacySource, id: "restored-fixture-source" }).execute();
  assert.equal((await listExternalCalendarSources(runtime.query)).length, 21);
  await assert.rejects(importExternalCalendar(runtime, input(0)), limitError);
  assert.equal(await deleteExternalCalendarSource(runtime.query, "restored-fixture-source"), true);
  assert.equal(await deleteExternalCalendarSource(runtime.query, first.source.id), true);
  await importExternalCalendar(runtime, input(1));
  assert.equal((await listExternalCalendarSources(runtime.query)).length, 20);
  assert.equal(await eventCount(), 8002);
}

test("external calendar imports enforce atomic source and event capacity on SQLite", async () => {
  const runtime = await sqliteRuntime();
  try {
    await assertExternalCalendarCapacity(runtime);
  } finally {
    await runtime.close();
  }
});

test("external calendar imports serialize source and event capacity across PostgreSQL connections", {
  skip: !postgresConfigured
}, async () => {
  const runtime = await postgresRuntime();
  const concurrent = createPersistenceRuntime(postgresOptions());
  try {
    await assertExternalCalendarCapacity(runtime, concurrent);
  } finally {
    await Promise.all([runtime.close(), concurrent.close()]);
  }
});

test("portable transfers remain atomic from SQLite to PostgreSQL and back", {
  skip: !postgresConfigured
}, async () => {
  const sqliteSource = await sqliteRuntime();
  const postgresTarget = await postgresRuntime();
  try {
    const result = await transferBetween(sqliteSource, postgresTarget);
    assert.deepEqual(result.target, result.source);
    assertContainsAuditHistory(result.targetAudit, result.sourceAudit);
    assert.equal(result.owner, "target-owner");
    assert.equal(result.actorCount > 0, true);
    assert.equal(result.actorsUnmapped, true);
    assert.deepEqual(result.integrity, { valid: true, foreignKeyViolations: 0 });
  } finally {
    await Promise.all([sqliteSource.close(), postgresTarget.close()]);
  }

  const postgresSource = await postgresRuntime();
  const sqliteTarget = await sqliteRuntime();
  try {
    const result = await transferBetween(postgresSource, sqliteTarget);
    assert.deepEqual(result.target, result.source);
    assertContainsAuditHistory(result.targetAudit, result.sourceAudit);
    assert.equal(result.owner, "target-owner");
    assert.equal(result.actorCount > 0, true);
    assert.equal(result.actorsUnmapped, true);
    assert.deepEqual(result.integrity, { valid: true, foreignKeyViolations: 0 });
  } finally {
    await Promise.all([postgresSource.close(), sqliteTarget.close()]);
  }
});
