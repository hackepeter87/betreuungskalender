import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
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
  assert.deepEqual(exceptions, []);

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

test("runtime candidate verification rejects cached-tag evidence", async () => {
  const guidance = await read("AGENTS.md");
  const maintenance = await read("docs/dependency-maintenance.md");
  const packageJson: unknown = JSON.parse(await read("package.json"));
  const directory = await mkdtemp(path.join(tmpdir(), "runtime-candidate-"));
  const logPath = path.join(directory, "docker.log");
  const dockerPath = path.join(directory, "docker");
  const buildIndexDigest = `sha256:${"a".repeat(64)}`;
  const buildPlatformDigest = `sha256:${"b".repeat(64)}`;
  const runtimeIndexDigest = `sha256:${"c".repeat(64)}`;
  const runtimePlatformDigest = `sha256:${"d".repeat(64)}`;
  const manifest = (indexDigest: string, platformDigest: string): string =>
    JSON.stringify({
      digest: indexDigest,
      manifests: [
        {
          digest: platformDigest,
          platform: { os: "linux", architecture: "amd64" }
        }
      ]
    });

  assert.ok(isUnknownRecord(packageJson) && isUnknownRecord(packageJson.scripts));
  assert.equal(
    packageJson.scripts["verify:runtime-candidate"],
    "bash scripts/verify-runtime-candidate.sh"
  );
  assert.match(guidance, /never use a\s+locally cached mutable tag as evidence/u);
  assert.match(maintenance, /pulls both tags for the explicit deployment platform/u);
  assert.match(maintenance, /index and platform-manifest digests/u);

  await writeFile(
    dockerPath,
    `#!/usr/bin/env bash
set -euo pipefail
printf '%s\\n' "$*" >> "$DOCKER_LOG"
if [[ -n "\${FAIL_PULL:-}" && "$*" == "$FAIL_PULL" ]]; then
  exit 23
fi
if [[ "\${1:-} \${2:-} \${3:-}" == "buildx imagetools inspect" ]]; then
  if [[ -n "\${FAIL_INSPECT:-}" && "$4" == "$FAIL_INSPECT" ]]; then
    exit 24
  fi
  if [[ "$4" == *"/node:"* ]]; then
    printf '%s\\n' "$BUILD_MANIFEST"
  else
    printf '%s\\n' "$RUNTIME_MANIFEST"
  fi
elif [[ "$1" == "run" && "$*" == *" node --version" ]]; then
  printf 'v26.15.0\\n'
elif [[ "$1" == "run" ]]; then
  printf '%s\\n' '{"node":"26.15.0","openssl":"3.5.10","libc6":"fixed","libssl3t64":"fixed"}'
fi
`,
    "utf8"
  );
  await chmod(dockerPath, 0o755);

  const runVerification = (environment: Record<string, string> = {}) =>
    spawnSync(
      "bash",
      [
        "scripts/verify-runtime-candidate.sh",
        "example.test/node:26.15.0",
        "example.test/runtime:nonroot",
        "26.15.0",
        "3.5.10",
        "linux/amd64"
      ],
      {
      cwd: root,
      encoding: "utf8",
      env: {
        ...process.env,
        BUILD_MANIFEST: manifest(buildIndexDigest, buildPlatformDigest),
        DOCKER_LOG: logPath,
        PATH: `${directory}:${process.env.PATH ?? ""}`,
        RUNTIME_MANIFEST: manifest(runtimeIndexDigest, runtimePlatformDigest),
        ...environment
      }
      }
    );

  const result = runVerification();

  assert.equal(result.status, 0, `${result.stderr}\n${await readFile(logPath, "utf8")}`);
  assert.match(result.stdout, /platform=linux\/amd64/u);
  assert.match(result.stdout, new RegExp(`build_index_digest=${buildIndexDigest}`, "u"));
  assert.match(result.stdout, new RegExp(`build_platform_digest=${buildPlatformDigest}`, "u"));
  assert.match(result.stdout, new RegExp(`runtime_index_digest=${runtimeIndexDigest}`, "u"));
  assert.match(result.stdout, new RegExp(`runtime_platform_digest=${runtimePlatformDigest}`, "u"));
  assert.match(result.stdout, /runtime_evidence=.*"openssl":"3\.5\.10"/u);

  const calls = (await readFile(logPath, "utf8")).trim().split("\n");
  assert.deepEqual(calls.slice(0, 2), [
    "pull --platform linux/amd64 example.test/node:26.15.0",
    "pull --platform linux/amd64 example.test/runtime:nonroot"
  ]);
  assert.ok(calls.includes(`pull --platform linux/amd64 example.test/node:26.15.0@${buildPlatformDigest}`));
  assert.ok(calls.includes(`pull --platform linux/amd64 example.test/runtime:nonroot@${runtimePlatformDigest}`));
  assert.ok(
    calls.some((call) =>
      call.startsWith(`run --rm --platform linux/amd64 example.test/node:26.15.0@${buildPlatformDigest}`)
    )
  );
  assert.ok(
    calls.some((call) =>
      call.includes("--entrypoint /nodejs/bin/node") &&
      call.includes("--platform linux/amd64") &&
      call.includes(`example.test/runtime:nonroot@${runtimePlatformDigest}`)
    )
  );

  await writeFile(logPath, "", "utf8");
  const failedPull = runVerification({
    FAIL_PULL: "pull --platform linux/amd64 example.test/runtime:nonroot"
  });
  assert.equal(failedPull.status, 23);
  assert.doesNotMatch(await readFile(logPath, "utf8"), /^run /mu);

  await writeFile(logPath, "", "utf8");
  const failedInspection = runVerification({
    FAIL_INSPECT: "example.test/runtime:nonroot"
  });
  assert.notEqual(failedInspection.status, 0);
  assert.doesNotMatch(await readFile(logPath, "utf8"), /^run /mu);
  await rm(directory, { recursive: true, force: true });
});
