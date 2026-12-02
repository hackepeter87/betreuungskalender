import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { parse } from "yaml";
import { isUnknownRecord } from "../shared/objects.js";

const root = process.cwd();

async function read(relativePath: string): Promise<string> {
  return readFile(path.join(root, relativePath), "utf8");
}

function externalActionReferences(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(externalActionReferences);
  if (!isUnknownRecord(value)) return [];
  const current = typeof value.uses === "string" ? [value.uses] : [];
  return [...current, ...Object.values(value).flatMap(externalActionReferences)];
}

function workflowSteps(value: unknown): Array<Record<string, unknown>> {
  if (!isUnknownRecord(value) || !isUnknownRecord(value.jobs)) return [];
  return Object.values(value.jobs)
    .filter(isUnknownRecord)
    .flatMap((job) => Array.isArray(job.steps) ? job.steps.filter(isUnknownRecord) : []);
}

test("Dependabot covers maintained dependency ecosystems on a bounded schedule", async () => {
  const config: unknown = parse(await read(".github/dependabot.yml"));
  assert.ok(isUnknownRecord(config));
  assert.equal(config.version, 2);
  assert.ok(Array.isArray(config.updates));

  const updates = config.updates.filter(isUnknownRecord);
  assert.deepEqual(
    updates.map((update) => update["package-ecosystem"]).sort(),
    ["docker", "github-actions", "npm"]
  );
  for (const update of updates) {
    assert.equal(update.directory, "/");
    assert.ok(isUnknownRecord(update.schedule));
    assert.equal(update.schedule.interval, "weekly");
    assert.equal(update.schedule.timezone, "Europe/Berlin");
    assert.ok(
      typeof update["open-pull-requests-limit"] === "number" &&
      update["open-pull-requests-limit"] <= 6
    );
  }

  const npm = updates.find((update) => update["package-ecosystem"] === "npm");
  assert.ok(npm && isUnknownRecord(npm.groups));
  const production = npm.groups["routine-production"];
  assert.ok(isUnknownRecord(production) && Array.isArray(production["exclude-patterns"]));
  for (const dependency of ["fastify", "openid-client", "better-sqlite3", "pg", "ical.js"]) {
    assert.ok(production["exclude-patterns"].includes(dependency));
  }
});

test("external workflow actions use immutable commit references", async () => {
  const workflowDirectory = path.join(root, ".github/workflows");
  const workflowFiles = (await readdir(workflowDirectory))
    .filter((file) => file.endsWith(".yml") || file.endsWith(".yaml"));
  const invalid: string[] = [];

  for (const file of workflowFiles) {
    const workflow: unknown = parse(await read(path.posix.join(".github/workflows", file)));
    for (const reference of externalActionReferences(workflow)) {
      if (reference.startsWith("./")) continue;
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*@[0-9a-f]{40}$/u.test(reference)) {
        invalid.push(`${file}: ${reference}`);
      }
    }
  }

  assert.deepEqual(invalid, []);
});

test("image vulnerability scanning fails closed and still publishes review evidence", async () => {
  const workflow: unknown = parse(await read(".github/workflows/trivy.yml"));
  const steps = workflowSteps(workflow);
  const gateScan = steps.find((step) => step.name === "Run Trivy release gate scan");
  assert.ok(gateScan && isUnknownRecord(gateScan.with));
  assert.equal(gateScan.with.version, "v0.77.0");
  assert.equal(gateScan.with.format, "json");
  assert.equal(gateScan.with.output, "trivy-results.json");
  assert.equal(gateScan.with.scanners, "vuln,secret");
  assert.equal(gateScan.with.severity, "CRITICAL,HIGH");
  assert.equal(gateScan.with["exit-code"], "0");
  assert.equal(gateScan.with.trivyignores, undefined);

  const validator = steps.find(
    (step) => step.name === "Validate reviewed vulnerability exceptions"
  );
  assert.ok(validator);
  assert.match(String(validator.run), /scripts\/validate-vulnerability-scan\.js/u);
  assert.match(String(validator.run), /compliance\/vulnerability-exceptions\.json/u);

  const evidenceScan = steps.find(
    (step) => step.name === "Run Trivy vulnerability evidence scan"
  );
  assert.ok(evidenceScan && isUnknownRecord(evidenceScan.with));
  assert.equal(evidenceScan.if, "always()");
  assert.equal(evidenceScan.with.version, "v0.77.0");
  assert.equal(evidenceScan.with.format, "sarif");
  assert.equal(evidenceScan.with.output, "trivy-results.sarif");
  assert.equal(evidenceScan.with.scanners, "vuln,secret");
  assert.equal(evidenceScan.with.severity, "CRITICAL,HIGH");
  assert.equal(evidenceScan.with["exit-code"], "0");
  assert.equal(evidenceScan.with["limit-severities-for-sarif"], true);
  assert.equal(evidenceScan.with["skip-setup-trivy"], true);

  const exceptionFile: unknown = JSON.parse(
    await read("compliance/vulnerability-exceptions.json")
  );
  assert.ok(isUnknownRecord(exceptionFile) && Array.isArray(exceptionFile.exceptions));
  const exceptions = exceptionFile.exceptions.filter(isUnknownRecord);
  assert.deepEqual(
    exceptions.map((exception) => exception.id).sort(),
    ["CVE-2026-107494", "CVE-2026-124709"]
  );
  const expectedPurls = [
    "pkg:deb/debian/libssl3t64@3.5.9-1~deb13u1?arch=amd64&distro=debian-13.8",
    "pkg:deb/debian/libssl3t64@3.5.9-1~deb13u1?arch=arm64&distro=debian-13.8"
  ];
  for (const exception of exceptions) {
    assert.deepEqual(exception.purls, expectedPurls);
    assert.equal(exception.packageName, "libssl3t64");
    assert.equal(exception.installedVersion, "3.5.9-1~deb13u1");
    assert.equal(exception.expiresOn, "2026-12-16");
    assert.equal(exception.owner, "repository-maintainers");
    assert.match(String(exception.trackingIssue), /\/issues\/911$/u);
    assert.match(String(exception.statement), /does not enable OpenSSL QUIC or HTTP\/3/u);
  }

  const upload = steps.find((step) => step.name === "Upload Trivy scan results to GitHub Security tab");
  assert.ok(upload);
  assert.equal(upload.if, "always()");
});

test("container build stages and promotions use immutable image references", async () => {
  for (const dockerfile of ["Dockerfile", "Dockerfile.release"]) {
    const externalImages = (await read(dockerfile))
      .split(/\r?\n/u)
      .map((line) => /^FROM\s+(\S+)/u.exec(line)?.[1])
      .filter((image): image is string => Boolean(image) && image !== "build" && image !== "production-deps");
    assert.ok(externalImages.length > 0);
    for (const image of externalImages) {
      assert.match(image, /@sha256:[0-9a-f]{64}$/u, `${dockerfile}: ${image}`);
    }
  }

  const testingPromotion = await read(".github/workflows/promote-testing.yml");
  assert.match(testingPromotion, /imagetools create[^\n]+"\$immutable_source"/u);
  const productionPromotion = await read(".github/workflows/promote-production.yml");
  assert.match(productionPromotion, /"\$\{\{ steps\.verify\.outputs\.immutable_ref \}\}"/u);
});
