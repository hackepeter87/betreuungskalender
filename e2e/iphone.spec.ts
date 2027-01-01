import { expect, test } from "@playwright/test";
import {
  createChild,
  createEntry,
  dateInCurrentMonth,
  expectNoDocumentHorizontalOverflow,
  expectNoUnavailableModalOverflow,
  navigate,
  openApp,
  resetApp
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetApp(request);
});

test("shows a compact tappable month grid on the dashboard at phone widths", async ({ page }) => {
  await openApp(page);

  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.reload();
    await expect(page.getByTestId("app-loading")).toBeHidden();

    const planning = page.getByTestId("dashboard-planning");
    const calendar = planning.locator(":scope > .calendar-panel");
    const upcoming = planning.locator(":scope > .dashboard-upcoming-panel");
    const grid = calendar.locator(".calendar-wrap--compact");
    await expect(calendar).toBeVisible();
    await expect(upcoming).toBeVisible();
    await expect(grid).toBeVisible();
    await expect(grid.locator(".calendar-weekdays > div:visible")).toHaveCount(7);
    const clippedDays = await calendar.evaluate((panel) => {
      const bounds = panel.getBoundingClientRect();
      return [...panel.querySelectorAll(".calendar-day__number")].filter((button) => {
        const { left, right } = button.getBoundingClientRect();
        return left < bounds.left || right > bounds.right;
      }).length;
    });
    expect(clippedDays).toBe(0);

    const day = grid.getByTestId(`calendar-day-${dateInCurrentMonth(8)}`);
    const dayBox = await day.boundingBox();
    expect(dayBox).not.toBeNull();
    expect(dayBox!.height).toBeGreaterThanOrEqual(44);
    await day.click();
    await expect(page.locator(".calendar-day-popover")).toBeVisible();
    await expect(page.locator(".calendar-day-popover")).toHaveAttribute("role", "dialog");
    await page.locator(".calendar-day-popover .calendar-day-popover__header .icon-button").click();
    await expect(page.locator(".calendar-day-popover")).toHaveCount(0);
    await expect(day).toBeFocused();
    await expectNoDocumentHorizontalOverflow(page);
  }
});

test("keeps first-use setup readable on a narrow screen", async ({
  page,
  request
}) => {
  await resetApp(request, { completeSetup: false });
  await openApp(page);

  await expect(page.getByTestId("mobile-app-logo")).toBeVisible();
  await expect(page.getByTestId("mobile-app-logo")).toHaveAttribute("src", "/icons/app-logo-nav.svg");
  await expect(page.getByTestId("setup-wizard")).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
  const roleCards = page.locator('[data-testid="setup-person-grid"] > article');
  await expect(roleCards).toHaveCount(2);
  const positions = await roleCards.evaluateAll((cards) => cards.map((card) => {
    const rect = card.getBoundingClientRect();
    return { left: rect.left, top: rect.top, right: rect.right };
  }));
  expect(positions[1].top).toBeGreaterThan(positions[0].top);
  expect(Math.abs(positions[0].left - positions[1].left)).toBeLessThanOrEqual(1);
  expect(Math.abs(positions[0].right - positions[1].right)).toBeLessThanOrEqual(1);
  await page.getByTestId("setup-primary-care-party-secondary-toggle").click();
  await expect(page.getByTestId("setup-primary-care-party-secondary")).toBeChecked();
  await expect(page.getByTestId("setup-secondary-care-party-name")).toHaveValue("Mutter");
  await page.getByTestId("setup-secondary-care-party-name").fill("");
  await expect(page.getByTestId("setup-primary-care-party-own")).toBeChecked();
  await page.getByTestId("setup-add-child").click();
  await page.getByTestId("setup-add-child").click();
  await expect(page.getByTestId("setup-child-card")).toHaveCount(3);
  await page.getByTestId("setup-child-card").nth(1).getByRole("button", { name: /Kind entfernen/ }).click();
  await expect(page.getByTestId("setup-child-card")).toHaveCount(2);
  await page.getByTestId("setup-add-child").click();
  await expect(page.getByTestId("setup-child-card")).toHaveCount(3);
  await expectNoDocumentHorizontalOverflow(page);
  await expect(page.getByTestId("setup-wizard-submit")).toBeVisible();
});

test("stacks external calendar import controls within the settings panel", async ({ page }) => {
  await openApp(page);
  await navigate(page, "settings");

  const manager = page.getByTestId("external-calendar-manager");
  const importGrid = manager.locator(".external-calendar-import-grid");

  const expectStackedImportControls = async (fieldSelector: string) => {
    const layout = await importGrid.evaluate((grid, selector) => {
      const field = grid.querySelector<HTMLElement>(selector);
      const action = grid.querySelector<HTMLElement>('[data-testid="external-calendar-import"]');
      if (!field || !action) throw new Error("External calendar import controls are missing");
      const gridRect = grid.getBoundingClientRect();
      const fieldRect = field.getBoundingClientRect();
      const actionRect = action.getBoundingClientRect();
      return {
        gridLeft: gridRect.left,
        gridRight: gridRect.right,
        fieldLeft: fieldRect.left,
        fieldRight: fieldRect.right,
        fieldBottom: fieldRect.bottom,
        actionLeft: actionRect.left,
        actionRight: actionRect.right,
        actionTop: actionRect.top
      };
    }, fieldSelector);

    expect(layout.fieldLeft).toBeGreaterThanOrEqual(layout.gridLeft - 1);
    expect(layout.fieldRight).toBeLessThanOrEqual(layout.gridRight + 1);
    expect(layout.actionLeft).toBeGreaterThanOrEqual(layout.gridLeft - 1);
    expect(layout.actionRight).toBeLessThanOrEqual(layout.gridRight + 1);
    expect(layout.actionTop).toBeGreaterThanOrEqual(layout.fieldBottom - 1);
  };

  for (const width of [390, 767, 768]) {
    await page.setViewportSize({ width, height: 844 });
    await manager.getByRole("button", { name: "ICS-Datei", exact: true }).click();
    await expectStackedImportControls(".external-calendar-file-field");
    await manager.getByRole("button", { name: "Feed-URL", exact: true }).click();
    await expectStackedImportControls(".external-calendar-url-field");
    await expectNoDocumentHorizontalOverflow(page);
  }
});

test("creates and displays a complete invitation link on mobile", async ({ page }) => {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    const json = (body: unknown, status = 200) => Promise.resolve(new Response(
      JSON.stringify(body),
      {
        status,
        headers: {
          "content-type": "application/json",
          "cache-control": "no-store, max-age=0"
        }
      }
    ));
    window.fetch = (input, init) => {
      const url = typeof input === "string"
        ? input
        : input instanceof Request
          ? input.url
          : String(input);
      const pathname = new URL(url, window.location.href).pathname;
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      if (pathname === "/api/session") {
        return json({
          authRequired: true,
          authenticated: true,
          setup: { complete: true, required: false },
          workspaceAccess: true,
          workspaceRole: "admin",
          isOwner: true,
          permissions: ["settings:view", "settings:manage", "members:manage"],
          user: { id: "user-owner-mobile", displayName: "Owner Mobile", role: "admin" }
        });
      }
      if (pathname === "/api/members" && method === "GET") return json([]);
      if (pathname === "/api/invitations" && method === "GET") return json([]);
      if (pathname === "/api/invitations/capabilities" && method === "GET") {
        return json({ emailDeliveryAvailable: false });
      }
      if (pathname === "/api/invitations/access-preview" && method === "POST") {
        const body = typeof init?.body === "string" ? JSON.parse(init.body) as Record<string, unknown> : {};
        return json({
          target: { type: "invitation" },
          roleModelVersion: "2026-10-01",
          after: {
            role: body.role,
            careDataScope: body.careDataScope,
            capabilities: {
              view: ["care_entries_view", "children_basic_view"],
              edit: [],
              administer: [],
              denied: ["care_entries_create", "care_entries_edit", "members_manage"]
            },
            globalData: ["child_identity"]
          },
          careParties: [],
          changes: {
            gainedCapabilities: ["care_entries_view", "children_basic_view"],
            lostCapabilities: [],
            gainedCarePartyIds: [],
            lostCarePartyIds: []
          },
          fingerprint: "invitation-mobile-preview"
        });
      }
      if (pathname === "/api/invitations" && method === "POST") {
        const now = new Date().toISOString();
        return json({
          invitation: {
            id: "invitation-mobile",
            role: "viewer",
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            createdAt: now,
            updatedAt: now,
            careDataScope: { type: "all" }
          },
          token: "invite_mobile_compatibility_token",
          invitationUrl: "https://bk.example.invalid/invite?token=invite_mobile_compatibility_token",
          emailDelivery: { status: "not_requested" }
        }, 201);
      }
      return originalFetch(input, init);
    };
  });
  await openApp(page);
  await navigate(page, "settings");

  const manager = page.getByTestId("member-invitations");
  await expect(manager).toBeVisible();
  await expect(manager.getByTestId("invitation-accept-form")).toHaveCount(0);
  await manager.getByRole("button", { name: "Einladung erstellen" }).click();
  await expect(page.getByRole("dialog", { name: "Einladung erstellen" })).toBeVisible();
  await manager.getByTestId("invitation-role").selectOption("viewer");
  await manager.getByRole("button", { name: "Einladung prüfen" }).click();
  const review = page.getByRole("dialog", { name: "Einladung prüfen" });
  await expect(review).toBeVisible();
  await expect(review).toHaveCSS("border-bottom-left-radius", "0px");
  await expect(review).toContainText("Kann ansehen");
  await review.getByRole("button", { name: "Einladung erstellen" }).click();

  const invitationLink = manager.getByTestId("invitation-created-link");
  await expect(invitationLink).toHaveValue(/\/invite\?token=.+/);
  await expect(manager.getByRole("button", { name: "Link kopieren" })).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
});

test("explains the iOS home-screen installation without blocking the app", async ({
  page
}) => {
  await openApp(page);
  const prompt = page.getByTestId("pwa-install-prompt");
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText("Zum Home-Bildschirm");
  await expect.poll(() => page.evaluate(async () => (
    await navigator.serviceWorker.getRegistrations()
  ).length)).toBe(0);
  await expectNoDocumentHorizontalOverflow(page);

  await prompt.getByRole("button", { name: "Verstanden" }).click();
  await expect(prompt).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("app-shell")).toBeVisible();
  await expect(page.getByTestId("pwa-install-prompt")).toHaveCount(0);
});

test("exposes operator legal information from the mobile menu", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("mobile-nav-more").click();
  const legalLinks = page.getByRole("navigation", { name: "Rechtliche Informationen" });
  await expect(legalLinks.getByRole("link", { name: "Impressum" })).toBeVisible();
  await legalLinks.getByRole("link", { name: "Impressum" }).click();
  await expect(page.locator("[data-legal-page]")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Impressum" })).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
});

test("uses mobile navigation and the agenda for entry creation", async ({
  page
}) => {
  const childName = "Mia Test";
  await openApp(page);
  await expect(page.getByTestId("mobile-navigation")).toBeVisible();
  await createChild(page, childName);

  await createEntry(page, {
    childName,
    startDay: 14,
    startTime: "14:00",
    endDay: 14,
    endTime: "16:00",
    note: "Fiktiver iPhone-Eintrag",
    withTripAndCost: true
  });

  await navigate(page, "calendar");
  await expect(page.getByTestId("calendar-view-agenda"))
    .toHaveClass(/is-active/);
  await expect(page.getByText(childName).first()).toBeVisible();

  await navigate(page, "entries");
  await expect(page.getByText(childName).first()).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
});

test("places one backup status after dashboard summaries on mobile", async ({ page }) => {
  await openApp(page);
  const dashboardBackup = page.getByTestId("dashboard-backup-status");
  const dashboardSummary = page.getByTestId("dashboard-summary-grid");
  await expect(dashboardBackup).toHaveCount(1);
  await expect(dashboardSummary.locator(":scope > *")).toHaveCount(2);
  const dashboardBackupBox = await dashboardBackup.boundingBox();
  const dashboardSummaryBox = await dashboardSummary.boundingBox();
  expect(dashboardBackupBox).toBeTruthy();
  expect(dashboardSummaryBox).toBeTruthy();
  expect(dashboardBackupBox!.y).toBeGreaterThanOrEqual(
    dashboardSummaryBox!.y + dashboardSummaryBox!.height
  );
  await expectNoDocumentHorizontalOverflow(page);
});

test("keeps mobile agenda scoped to the selected month", async ({
  page,
  request
}) => {
  const childResponse = await request.post("/api/children", {
    data: {
      name: "Agenda Kind",
      birthMonth: 5,
      birthYear: 2018,
      color: "#0f8b83"
    }
  });
  expect(childResponse.ok()).toBeTruthy();
  const child = await childResponse.json() as { id: string };

  const marchHoliday = await request.post("/api/holiday-periods", {
    data: {
      name: "Osterferien 2026 Nordrhein-Westfalen",
      startDate: "2026-03-30",
      endDate: "2026-04-11",
      childIds: [child.id],
      assignedTo: "shared"
    }
  });
  expect(marchHoliday.ok()).toBeTruthy();

  const julyHoliday = await request.post("/api/holiday-periods", {
    data: {
      name: "Sommerferien 2026 Nordrhein-Westfalen",
      startDate: "2026-07-20",
      endDate: "2026-08-04",
      childIds: [child.id],
      assignedTo: "shared"
    }
  });
  expect(julyHoliday.ok()).toBeTruthy();

  await openApp(page);
  await navigate(page, "calendar");
  await page.getByTestId("month-picker").fill("2026-07");
  await expect(page.getByTestId("calendar-view-agenda")).toHaveClass(/is-active/);
  await expect(page.getByText("Juli 2026").first()).toBeVisible();
  await expect(page.getByText("Osterferien 2026 Nordrhein-Westfalen")).toHaveCount(0);
  await expect(page.getByText("Sommerferien 2026 Nordrhein-Westfalen").first()).toBeVisible();
  await expect(page.getByTestId("agenda-day-2026-08-01")).toHaveCount(0);
  await expect(page.getByTestId("agenda-day-2026-08-04")).toHaveCount(0);
  await expectNoDocumentHorizontalOverflow(page);
});

test("shows multi-day care and unavailability on every occupied agenda day", async ({
  page,
  request
}) => {
  const childResponse = await request.post("/api/children", {
    data: {
      name: "Mehrtag Kind",
      birthMonth: 5,
      birthYear: 2018,
      color: "#0f8b83"
    }
  });
  expect(childResponse.ok()).toBeTruthy();
  const child = await childResponse.json() as { id: string };

  const partyResponse = await request.post("/api/care-parties", {
    data: { name: "Betreuung", kind: "other" }
  });
  expect(partyResponse.ok()).toBeTruthy();
  const party = await partyResponse.json() as { id: string };

  const careResponse = await request.post("/api/care-entries", {
    data: {
      startDateTime: "2026-08-03T17:00:00+02:00",
      endDateTime: "2026-08-05T19:00:00+02:00",
      childIds: [child.id],
      status: "completed",
      overnight: true,
      schoolHandover: false,
      holiday: false,
      weekend: false,
      additionalCare: false,
      responsiblePartyId: party.id,
      location: "other",
      customLocation: "Fiktiver Ort",
      hasEvidence: false,
      trips: [],
      costs: []
    }
  });
  expect(careResponse.ok()).toBeTruthy();
  const care = await careResponse.json() as { id: string };

  const midnightResponse = await request.post("/api/care-entries", {
    data: {
      startDateTime: "2026-08-07T16:00:00+02:00",
      endDateTime: "2026-08-08T00:00:00+02:00",
      childIds: [child.id],
      status: "completed",
      overnight: false,
      schoolHandover: false,
      holiday: false,
      weekend: false,
      additionalCare: false,
      responsiblePartyId: party.id,
      location: "other",
      customLocation: "Fiktiver Ort",
      hasEvidence: false,
      trips: [],
      costs: []
    }
  });
  expect(midnightResponse.ok()).toBeTruthy();
  const midnight = await midnightResponse.json() as { id: string };

  const unavailableResponse = await request.post("/api/unavailable-periods", {
    data: {
      startDateTime: "2026-08-10T08:00:00+02:00",
      endDateTime: "2026-08-12T17:00:00+02:00",
      category: "duty",
      dutyRelated: true,
      affectsContact: false,
      affectsHolidays: false,
      scope: "own_unavailability",
      location: "Fiktive Dienststätte",
      childIds: []
    }
  });
  expect(unavailableResponse.ok()).toBeTruthy();
  const unavailable = await unavailableResponse.json() as { id: string };

  await openApp(page);
  await navigate(page, "calendar");
  await page.getByTestId("month-picker").fill("2026-08");

  const careCards = page.getByTestId(`agenda-entry-${care.id}`);
  await expect(careCards).toHaveCount(3);
  await expect(page.getByTestId("agenda-day-2026-08-03").getByTestId(`agenda-entry-${care.id}-day`)).toHaveText("Beginn 17:00");
  await expect(page.getByTestId("agenda-day-2026-08-04").getByTestId(`agenda-entry-${care.id}-day`)).toHaveText("Ganzer Tag");
  await expect(page.getByTestId("agenda-day-2026-08-05").getByTestId(`agenda-entry-${care.id}-day`)).toHaveText("Ende 19:00");
  for (const range of await page.getByTestId(`agenda-entry-${care.id}-range`).all()) {
    await expect(range).toContainText("03.08.2026");
    await expect(range).toContainText("05.08.2026");
  }

  await expect(page.getByTestId(`agenda-entry-${midnight.id}`)).toHaveCount(1);
  await expect(page.getByTestId("agenda-day-2026-08-07").getByTestId(`agenda-entry-${midnight.id}`)).toBeVisible();
  await expect(page.getByTestId("agenda-day-2026-08-08").getByTestId(`agenda-entry-${midnight.id}`)).toHaveCount(0);

  await expect(page.getByTestId(`agenda-unavailable-${unavailable.id}`)).toHaveCount(3);
  await expect(page.getByTestId("agenda-day-2026-08-10").getByTestId(`agenda-unavailable-${unavailable.id}-day`)).toHaveText("Beginn 08:00");
  await expect(page.getByTestId("agenda-day-2026-08-11").getByTestId(`agenda-unavailable-${unavailable.id}-day`)).toHaveText("Ganzer Tag");
  await expect(page.getByTestId("agenda-day-2026-08-12").getByTestId(`agenda-unavailable-${unavailable.id}-day`)).toHaveText("Ende 17:00");
  await expectNoDocumentHorizontalOverflow(page);
});

test("keeps critical mobile pages within the viewport", async ({
  page,
  request
}) => {
  const childResponse = await request.post("/api/children", {
    data: {
      name: "Layout Kind",
      birthMonth: 4,
      birthYear: 2019,
      color: "#6b63e5"
    }
  });
  expect(childResponse.ok()).toBeTruthy();
  const child = await childResponse.json() as { id: string };

  const partyResponse = await request.post("/api/care-parties", {
    data: {
      name: "Vater",
      kind: "father"
    }
  });
  expect(partyResponse.ok()).toBeTruthy();
  const party = await partyResponse.json() as { id: string };

  await request.post("/api/holiday-periods", {
    data: {
      name: "Sommerferien 2026 Nordrhein-Westfalen",
      startDate: "2026-07-20",
      endDate: "2026-08-04",
      childIds: [child.id],
      assignedTo: "shared"
    }
  });
  await request.post("/api/care-entries", {
    data: {
      startDateTime: "2026-07-31T16:00:00.000Z",
      endDateTime: "2026-08-02T18:00:00.000Z",
      childIds: [child.id],
      status: "planned",
      overnight: true,
      schoolHandover: false,
      holiday: true,
      weekend: true,
      additionalCare: false,
      responsiblePartyId: party.id,
      location: "other",
      customLocation: "Anderer Ort",
      hasEvidence: false,
      trips: [],
      costs: []
    }
  });
  await request.post("/api/unavailable-periods", {
    data: {
      startDateTime: "2026-07-02T08:00:00.000Z",
      endDateTime: "2026-07-04T17:00:00.000Z",
      category: "duty",
      dutyRelated: true,
      affectsContact: false,
      affectsHolidays: false,
      scope: "own_unavailability",
      location: "Dienststätte",
      childIds: []
    }
  });

  await openApp(page);
  await navigate(page, "calendar");
  await page.getByTestId("month-picker").fill("2026-07");
  await expect(page.getByTestId("mobile-entry-create")).toHaveCount(0);
  await expect(page.getByTestId("calendar-add-entry")).toBeVisible();
  const unavailableRange = page.locator('[data-testid^="agenda-unavailable-"][data-testid$="-range"]').first();
  await expect(unavailableRange).toContainText("02.07.");
  await expect(unavailableRange).toContainText("04.07.");
  await page.getByTestId("calendar-add-entry").click();
  const entryForm = page.getByTestId("entry-form");
  await expect(entryForm).toBeVisible();
  const entryFormBox = await entryForm.boundingBox();
  expect(entryFormBox).toBeTruthy();
  for (const field of await entryForm.locator(".date-time-field-grid input").all()) {
    const fieldBox = await field.boundingBox();
    expect(fieldBox).toBeTruthy();
    expect(fieldBox!.height).toBeGreaterThanOrEqual(43.5);
    expect(fieldBox!.x).toBeGreaterThanOrEqual(entryFormBox!.x - 1);
    expect(fieldBox!.x + fieldBox!.width).toBeLessThanOrEqual(entryFormBox!.x + entryFormBox!.width + 1);
  }
  for (const helpButton of await entryForm.locator(".field-help-button").all()) {
    const helpButtonBox = await helpButton.boundingBox();
    expect(helpButtonBox).toBeTruthy();
    expect(helpButtonBox!.width).toBeGreaterThanOrEqual(43.5);
    expect(helpButtonBox!.height).toBeGreaterThanOrEqual(43.5);
    expect(helpButtonBox!.x + helpButtonBox!.width).toBeLessThanOrEqual(entryFormBox!.x + entryFormBox!.width + 1);
  }
  for (const toggle of await entryForm.locator(".toggle-row .toggle").all()) {
    const toggleBox = await toggle.boundingBox();
    expect(toggleBox).toBeTruthy();
    expect(toggleBox!.height).toBeGreaterThanOrEqual(43.5);
    expect(toggleBox!.x + toggleBox!.width).toBeLessThanOrEqual(entryFormBox!.x + entryFormBox!.width + 1);
  }
  for (const section of await entryForm.locator(".form-section--collapsible").all()) {
    const summary = section.locator(":scope > .form-section__summary");
    await summary.scrollIntoViewIfNeeded();
    const sectionBox = await section.boundingBox();
    const summaryBox = await summary.boundingBox();
    expect(sectionBox).toBeTruthy();
    expect(summaryBox).toBeTruthy();
    expect(summaryBox!.height).toBeLessThanOrEqual(46);
    expect(summaryBox!.x).toBeGreaterThanOrEqual(sectionBox!.x - 1);
    expect(summaryBox!.x + summaryBox!.width).toBeLessThanOrEqual(sectionBox!.x + sectionBox!.width + 1);
  }
  await page.getByRole("button", { name: "Abbrechen" }).first().click();
  await expect(entryForm).toBeHidden();
  await expectNoDocumentHorizontalOverflow(page);

  for (const destination of [
    "dashboard",
    "calendar",
    "entries",
    "analytics",
    "holidays",
    "backup",
    "audit",
    "unavailable",
    "settings"
  ] as const) {
    await navigate(page, destination);
    await expectNoDocumentHorizontalOverflow(page);
  }

  await navigate(page, "entries");
  const entryStatusFilters = page.getByTestId("entries-status-filter");
  await entryStatusFilters.scrollIntoViewIfNeeded();
  await expect(entryStatusFilters).toBeVisible();
  const filterMetrics = await entryStatusFilters.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    buttonCount: element.querySelectorAll("button").length
  }));
  expect(filterMetrics.buttonCount).toBe(5);
  expect(filterMetrics.scrollWidth).toBeLessThanOrEqual(filterMetrics.clientWidth + 1);
  const entryStatusFiltersBox = await entryStatusFilters.boundingBox();
  expect(entryStatusFiltersBox).toBeTruthy();
  for (const filterButton of await entryStatusFilters.locator("button").all()) {
    const filterButtonBox = await filterButton.boundingBox();
    expect(filterButtonBox).toBeTruthy();
    expect(filterButtonBox!.x).toBeGreaterThanOrEqual(entryStatusFiltersBox!.x - 1);
    expect(filterButtonBox!.x + filterButtonBox!.width).toBeLessThanOrEqual(
      entryStatusFiltersBox!.x + entryStatusFiltersBox!.width + 1
    );
  }
  await expectNoDocumentHorizontalOverflow(page);

  await navigate(page, "analytics");
  const exportActions = page.locator(".analytics-export-actions").first();
  await exportActions.scrollIntoViewIfNeeded();
  await expect(exportActions).toBeVisible();
  const exportActionsBox = await exportActions.boundingBox();
  expect(exportActionsBox).toBeTruthy();
  for (const exportAction of await exportActions.locator(".action-with-help").all()) {
    const exportActionBox = await exportAction.boundingBox();
    expect(exportActionBox).toBeTruthy();
    expect(exportActionBox!.x).toBeGreaterThanOrEqual(exportActionsBox!.x - 1);
    expect(exportActionBox!.x + exportActionBox!.width).toBeLessThanOrEqual(exportActionsBox!.x + exportActionsBox!.width + 1);
    expect(exportActionBox!.width).toBeGreaterThan(exportActionsBox!.width * 0.9);
    for (const actionPart of await exportAction.locator(":scope > *").all()) {
      const actionPartBox = await actionPart.boundingBox();
      expect(actionPartBox).toBeTruthy();
      expect(actionPartBox!.x).toBeGreaterThanOrEqual(exportActionBox!.x - 1);
      expect(actionPartBox!.x + actionPartBox!.width).toBeLessThanOrEqual(exportActionBox!.x + exportActionBox!.width + 1);
    }
  }
  await expectNoDocumentHorizontalOverflow(page);

  await navigate(page, "settings");
  const notificationPreferences = page.getByTestId("notification-preferences");
  await notificationPreferences.scrollIntoViewIfNeeded();
  await expect(notificationPreferences).toBeVisible();
  await expect(notificationPreferences.getByTestId("notification-delivery-status")).toBeVisible();
  await expect(notificationPreferences.getByTestId("notification-event-preferences")).toBeVisible();
  await expect(notificationPreferences).not.toContainText("E-Mail");
  await expect(notificationPreferences).not.toContainText("Email");
  await expect(notificationPreferences).not.toContainText("SMTP");
  await expect(notificationPreferences.locator(".notification-preferences-row--head > span")).toHaveCount(3);
  for (const preferenceRow of await notificationPreferences.locator(".notification-preferences-row").all()) {
    const preferenceRowBox = await preferenceRow.boundingBox();
    expect(preferenceRowBox).toBeTruthy();
    for (const preferenceCell of await preferenceRow.locator(":scope > *").all()) {
      const preferenceCellBox = await preferenceCell.boundingBox();
      expect(preferenceCellBox).toBeTruthy();
      expect(preferenceCellBox!.x).toBeGreaterThanOrEqual(preferenceRowBox!.x - 1);
      expect(preferenceCellBox!.x + preferenceCellBox!.width).toBeLessThanOrEqual(
        preferenceRowBox!.x + preferenceRowBox!.width + 1
      );
    }
  }
  await expectNoDocumentHorizontalOverflow(page);

  const calendarFeedManager = page.getByTestId("calendar-feed-manager");
  await calendarFeedManager.scrollIntoViewIfNeeded();
  await expect(calendarFeedManager).toBeVisible();
  await calendarFeedManager.getByTestId("calendar-feed-scope").selectOption(`party:${party.id}`);
  await calendarFeedManager.getByTestId("calendar-feed-rotate").click();
  await expect(calendarFeedManager).toContainText("Feed aktiv seit");
  await expect(calendarFeedManager.getByTestId("calendar-feed-status-group")).toContainText("stündliche Aktualisierung");
  await expect(calendarFeedManager.getByTestId("calendar-feed-scope-group")).toBeVisible();
  await expect(calendarFeedManager.getByTestId("calendar-feed-link-group")).toBeVisible();
  const calendarFeedManagerBox = await calendarFeedManager.boundingBox();
  expect(calendarFeedManagerBox).toBeTruthy();
  for (const feedElementSelector of [
    ".calendar-feed-status",
    ".calendar-feed-scope-field",
    ".settings-note"
  ]) {
    const feedElement = calendarFeedManager.locator(feedElementSelector).first();
    await feedElement.scrollIntoViewIfNeeded();
    const feedElementBox = await feedElement.boundingBox();
    expect(feedElementBox).toBeTruthy();
    expect(feedElementBox!.x).toBeGreaterThanOrEqual(calendarFeedManagerBox!.x - 1);
    expect(feedElementBox!.x + feedElementBox!.width).toBeLessThanOrEqual(calendarFeedManagerBox!.x + calendarFeedManagerBox!.width + 1);
  }
  const feedHelpButton = calendarFeedManager.locator(".calendar-feed-scope-field .field-help-button").first();
  const feedHelpButtonBox = await feedHelpButton.boundingBox();
  expect(feedHelpButtonBox).toBeTruthy();
  expect(feedHelpButtonBox!.width).toBeGreaterThanOrEqual(43.5);
  expect(feedHelpButtonBox!.height).toBeGreaterThanOrEqual(43.5);
  await expectNoDocumentHorizontalOverflow(page);

  await navigate(page, "holidays");
  const holidaySummary = page.locator(".summary-strip--five").first();
  await holidaySummary.scrollIntoViewIfNeeded();
  await expect(holidaySummary).toBeVisible();
  const holidaySummaryBox = await holidaySummary.boundingBox();
  const finalHolidayMetricBox = await holidaySummary.locator(":scope > div").nth(4).boundingBox();
  expect(holidaySummaryBox).toBeTruthy();
  expect(finalHolidayMetricBox).toBeTruthy();
  expect(finalHolidayMetricBox!.x).toBeGreaterThanOrEqual(holidaySummaryBox!.x - 1);
  expect(finalHolidayMetricBox!.x + finalHolidayMetricBox!.width).toBeLessThanOrEqual(
    holidaySummaryBox!.x + holidaySummaryBox!.width + 1
  );
  expect(finalHolidayMetricBox!.width).toBeGreaterThan(holidaySummaryBox!.width * 0.9);

  const statsGrid = page.locator(".stats-grid").first();
  await statsGrid.scrollIntoViewIfNeeded();
  await expect(statsGrid).toContainText("Vater");
  const statsGridBox = await statsGrid.boundingBox();
  expect(statsGridBox).toBeTruthy();
  for (const statCard of await statsGrid.locator(":scope > div").all()) {
    const statCardBox = await statCard.boundingBox();
    expect(statCardBox).toBeTruthy();
    expect(statCardBox!.x).toBeGreaterThanOrEqual(statsGridBox!.x - 1);
    expect(statCardBox!.x + statCardBox!.width).toBeLessThanOrEqual(statsGridBox!.x + statsGridBox!.width + 1);
  }
  await expectNoDocumentHorizontalOverflow(page);
});

test("shows link-based onboarding completion once without retaining the query", async ({
  page
}) => {
  await page.goto("/?onboarding=invitation");
  await expect(page.getByTestId("app-loading")).toBeHidden();

  const notice = page.getByTestId("onboarding-completion-notice");
  await expect(notice).toBeVisible();
  await expect(notice).toContainText("Einladung wurde angenommen");
  await expect(page).toHaveURL(/\/$/);

  await notice.getByRole("button", { name: "Schließen" }).click();
  await expect(notice).toHaveCount(0);
});

test("guides a custom care series through the mobile flow", async ({
  page,
  request
}) => {
  await openApp(page);
  await createChild(page, "Regel Layout Kind");

  await navigate(page, "contact");
  await expect(page.getByTestId("contact-mobile-step-1")).toHaveAttribute("aria-current", "step");
  await page.getByTestId("contact-mobile-next-step").click();
  await expect(page.getByTestId("contact-mobile-step-2")).toHaveAttribute("aria-current", "step");
  await page.getByTestId("contact-pattern-start-date").fill("2026-07-01");
  await page.getByTestId("contact-first-end-date").fill("2026-07-01");
  await page.getByTestId("contact-pattern-friday-start-time").fill("15:00");
  await page.getByTestId("contact-pattern-sunday-end-time").fill("18:00");

  await page.getByTestId("contact-mobile-next-step").click();
  await expect(page.getByTestId("contact-mobile-step-3")).toHaveAttribute("aria-current", "step");
  await page.getByTestId("contact-repeat-preset").selectOption("custom");
  await page.getByTestId("contact-recurrence-frequency").selectOption("weekly");
  await page.getByTestId("contact-recurrence-interval").fill("3");
  const friday = page.getByTestId("contact-weekday-FR");
  if (await friday.locator("input").isChecked()) await friday.click();
  await page.getByTestId("contact-weekday-MO").click();
  await page.getByTestId("contact-weekday-TH").click();
  const segmentRow = page.locator(".rule-segment-row").first();
  await segmentRow.scrollIntoViewIfNeeded();
  await expect(segmentRow).toBeVisible();

  const rowBox = await segmentRow.boundingBox();
  expect(rowBox).toBeTruthy();
  for (const input of await segmentRow.locator("input").all()) {
    const inputBox = await input.boundingBox();
    expect(inputBox).toBeTruthy();
    expect(inputBox!.x).toBeGreaterThanOrEqual(rowBox!.x - 1);
    expect(inputBox!.x + inputBox!.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width + 1);
  }

  await page.getByTestId("contact-mobile-next-step").click();
  await expect(page.getByTestId("contact-mobile-step-4")).toHaveAttribute("aria-current", "step");
  await expect(page.getByTestId("contact-recurrence-summary")).toContainText("Benutzerdefinierter Rhythmus");
  await page.getByTestId("contact-pattern-save").click();
  await expect(page.getByTestId("contact-message")).toContainText("Betreuungsserie gespeichert");

  const summary = page.locator(".summary-strip--seven").first();
  await summary.scrollIntoViewIfNeeded();
  await expect(summary).toBeVisible();
  const summaryBox = await summary.boundingBox();
  const finalMetricBox = await summary.locator(":scope > div").nth(6).boundingBox();
  expect(summaryBox).toBeTruthy();
  expect(finalMetricBox).toBeTruthy();
  expect(finalMetricBox!.x).toBeGreaterThanOrEqual(summaryBox!.x - 1);
  expect(finalMetricBox!.x + finalMetricBox!.width).toBeLessThanOrEqual(summaryBox!.x + summaryBox!.width + 1);
  expect(finalMetricBox!.width).toBeGreaterThan(summaryBox!.width * 0.9);

  const generatedEntry = page.getByTestId("contact-generated-entry").first();
  await generatedEntry.scrollIntoViewIfNeeded();
  await expect(generatedEntry).toBeVisible();
  const generatedEntryBox = await generatedEntry.boundingBox();
  expect(generatedEntryBox).toBeTruthy();
  await expect(generatedEntry.locator(".rule-entry__actions")).toHaveCount(0);

  const entriesResponse = await request.get("/api/care-entries");
  expect(entriesResponse.ok()).toBeTruthy();
  const recurringEntry = (await entriesResponse.json() as Array<{
    id: string;
    generatedByPatternId?: string;
    startDateTime: string;
  }>).find((entry) => entry.generatedByPatternId);
  expect(recurringEntry).toBeTruthy();

  await navigate(page, "calendar");
  await page.getByTestId("month-picker").fill(recurringEntry!.startDateTime.slice(0, 7));
  await page.getByTestId(`agenda-entry-${recurringEntry!.id}`).first().click();
  const scopeChoice = page.getByTestId("rule-entry-edit-choice");
  await expect(scopeChoice).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
  await scopeChoice.getByTestId("rule-entry-scope-following").click();
  await expect(page.getByTestId("recurring-care-series-form")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Diesen und folgende Termine ändern" })).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
  await page.getByRole("button", { name: "Zurück zur Auswahl" }).click();
  await scopeChoice.getByTestId("rule-entry-scope-series").click();
  await expect(page.getByTestId("recurring-care-series-form")).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
  await page.getByRole("button", { name: "Zurück zur Auswahl" }).click();
  await page.getByTestId("rule-entry-scope-occurrence").click();
  await expect(page.getByTestId("entry-form")).toBeVisible();
  await expectNoDocumentHorizontalOverflow(page);
});

test("opens authenticated user menu from the mobile header", async ({
  page
}) => {
  await page.addInitScript(() => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === "string"
        ? input
        : input instanceof Request
          ? input.url
          : String(input);
      if (new URL(url, window.location.href).pathname === "/api/session") {
        return Promise.resolve(new Response(JSON.stringify({
          authRequired: true,
          authenticated: true,
          user: {
            id: "user_e2e_parent",
            displayName: "Nils Demo",
            role: "parent",
            email: "parent@example.test"
          },
          logoutUrl: "/oauth2/sign_out"
        }), {
          status: 200,
          headers: { "content-type": "application/json" }
        }));
      }
      return originalFetch(input, init);
    };
  });

  await openApp(page);
  await expect(page.getByTestId("mobile-auth-session")).toBeVisible();
  await expect(page.getByTestId("mobile-auth-menu")).toHaveCount(0);
  await page.getByTestId("mobile-auth-session").click();
  await expect(page.getByTestId("mobile-auth-menu")).toBeVisible();
  await expect(page.getByTestId("mobile-auth-menu")).toContainText("Nils Demo");
  await expect(page.getByTestId("mobile-auth-menu")).toContainText("parent");
  await expect(page.getByTestId("mobile-auth-logout")).toBeVisible();
  await expect(page.getByTestId("mobile-auth-logout")).toHaveAttribute(
    "href",
    "/oauth2/sign_out"
  );
  await expectNoDocumentHorizontalOverflow(page);
});

test("explains read-only mode on mobile when the server is unavailable", async ({
  context,
  page
}) => {
  await openApp(page);
  await navigate(page, "calendar");
  await navigate(page, "dashboard");

  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));

  const banner = page.getByTestId("offline-banner");
  await expect(banner).toHaveAttribute("data-state", "readonly");
  await expect(page.getByTestId("offline-existing-data")).toBeVisible();
  await expect(page.getByTestId("mobile-entry-create")).toBeDisabled();

  await navigate(page, "calendar");
  await expect(page.getByTestId("page-calendar")).toBeVisible();
  await expect(page.getByTestId("calendar-add-entry")).toBeDisabled();

  await context.setOffline(false);
});

test("keeps the unavailability modal contained on mobile", async ({ page }) => {
  await openApp(page);
  await navigate(page, "unavailable");
  await page.getByTestId("unavailable-add").click();
  await expect(page.getByTestId("unavailable-form")).toBeVisible();
  await expectNoUnavailableModalOverflow(page);
});
