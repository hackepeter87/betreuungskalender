import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import {
  REQUIRED_DOCKERIGNORE_RULES,
  REQUIRED_GITIGNORE_RULES,
  classifySensitiveArtifact,
  composePublishesAppPort,
  findMissingDockerignoreRules,
  findMissingGitignoreRules,
  hasChangelogRelease,
  hasReadmeReleaseLink,
  hasReleaseNotesHeading,
  helmChartAppVersion,
  isImageOutsideScreenshotDirectory,
  parseEnvValue,
  isValidSemver,
  releaseNotesPathForVersion,
  releaseWorkflowUsesArchiveBuilder,
  releaseWorkflowPublishesHelmChart,
  releaseTagForVersion
} from "./release-check.js";
import {
  collectReleaseArchiveEntries,
  createReleaseArchive,
  RELEASE_ARCHIVE_INPUTS,
  validateReleaseArchiveEntries
} from "./release-archive.js";

test("reads Helm appVersion and requires the verified release archive builder", () => {
  assert.equal(helmChartAppVersion('appVersion: "1.19.0"\n'), "1.19.0");
  assert.equal(helmChartAppVersion("appVersion: 1.19.0\n"), "1.19.0");
  assert.equal(helmChartAppVersion("version: 0.1.0\n"), undefined);
  assert.equal(
    releaseWorkflowUsesArchiveBuilder(
      `jobs:
  artifact:
    steps:
      - name: Create runtime archive
        run: >-
          node scripts/release-archive.js
          "betreuungskalender-\${GITHUB_REF_NAME}.tar.gz"
          "\${GITHUB_REF_NAME}"
      - uses: actions/upload-artifact@pinned
        with:
          path: |
            betreuungskalender-\${{ github.ref_name }}.tar.gz
            betreuungskalender-\${{ github.ref_name }}.tar.gz.sha256
          if-no-files-found: error`
    ),
    true
  );
  assert.equal(
    releaseWorkflowUsesArchiveBuilder(
      `jobs:
  artifact:
    steps:
      - name: Create runtime archive
        run: node scripts/release-archive.js "betreuungskalender-\${GITHUB_REF_NAME}.tar.gz" "\${GITHUB_REF_NAME}"
      - run: gtar --create --gzip --file "betreuungskalender-\${GITHUB_REF_NAME}.tar.gz" dist
      - uses: actions/upload-artifact@pinned
        with:
          path: |
            betreuungskalender-\${{ github.ref_name }}.tar.gz
            betreuungskalender-\${{ github.ref_name }}.tar.gz.sha256
          if-no-files-found: error`
    ),
    false
  );
});

test("release archive member validation uses the shared explicit manifest", () => {
  const entries = ["dist/", "docs/", "docs/release-notes/", "docs/release-notes/v1.36.2.md"];
  assert.deepEqual(
    validateReleaseArchiveEntries(entries, entries, "v1.36.2"),
    {
      missing: [],
      unexpected: [],
      duplicates: [],
      releaseNotesPath: "docs/release-notes/v1.36.2.md",
      releaseNotesPresent: true
    }
  );

  const withUnexpected = [...entries, "docs/compose.oidc.yml"];
  assert.deepEqual(
    validateReleaseArchiveEntries(withUnexpected, entries, "v1.36.2").unexpected,
    ["docs/compose.oidc.yml"]
  );
  assert.equal(
    validateReleaseArchiveEntries(entries.filter((entry) => entry !== "dist/"), entries, "v1.36.2")
      .missing.includes("dist"),
    true
  );
  assert.deepEqual(
    validateReleaseArchiveEntries([...entries, "dist/"], entries, "v1.36.2").duplicates,
    ["dist"]
  );
});

test("release archive builder creates a verified archive and checksum", async (context) => {
  const root = mkdtempSync(join(tmpdir(), "betreuungskalender-release-"));
  context.after(() => rmSync(root, { recursive: true, force: true }));
  const directoryInputs = new Set(["dist", "dist-server", "charts", "docs", "artifacts/compliance"]);

  for (const input of RELEASE_ARCHIVE_INPUTS) {
    const target = join(root, input);
    if (directoryInputs.has(input)) {
      mkdirSync(target, { recursive: true });
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `${input}\n`, "utf8");
  }
  const releaseNotes = join(root, "docs/release-notes/v1.36.2.md");
  mkdirSync(dirname(releaseNotes), { recursive: true });
  writeFileSync(releaseNotes, "# v1.36.2\n", "utf8");
  const expectedEntries = collectReleaseArchiveEntries(root);

  await createReleaseArchive({
    cwd: root,
    output: "betreuungskalender-v1.36.2.tar.gz",
    releaseTag: "v1.36.2"
  });

  const archive = join(root, "betreuungskalender-v1.36.2.tar.gz");
  assert.equal(existsSync(archive), true);
  assert.ok(expectedEntries.includes("docs/release-notes/v1.36.2.md"));
  const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  assert.equal(
    readFileSync(`${archive}.sha256`, "utf8"),
    `${digest}  betreuungskalender-v1.36.2.tar.gz\n`
  );
});
test("release workflow publishes and verifies the Helm OCI chart", () => {
  const workflow = readFileSync(
    resolve(".github", "workflows", "publish-release-chart.yml"),
    "utf8"
  );

  assert.equal(releaseWorkflowPublishesHelmChart(workflow), true);
  assert.match(workflow, /release:\n\s+types: \[published\]/);
  assert.match(workflow, /CHART_REPOSITORY: ghcr\.io\/\$\{\{ github\.repository_owner \}\}\/charts/);
  assert.match(workflow, /helm registry logout "\$REGISTRY"/);
  assert.match(workflow, /git rev-parse "refs\/tags\/\$\{RELEASE_TAG\}\^\{commit\}"/);
  assert.doesNotMatch(workflow, /npm ci|release:check:strict/);
});

test("allows source and documentation files whose names mention backup or export", () => {
  const allowed = [
    ".env.example",
    "deploy/app.env.demo.example",
    "e2e/fixtures/external-calendar.ics",
    "e2e/fixtures/external-calendar-replacement.ics",
    "docs/backup-restore.md",
    "docs/systemd/betreuungskalender-backup.service",
    "docs/systemd/betreuungskalender-backup.timer",
    "scripts/backup.js",
    "scripts/release-check.js",
    "src/lib/export.ts",
    "src/components/MobileExportNotice.tsx",
    "src/pages/BackupPage.tsx"
  ];

  for (const path of allowed) {
    assert.equal(classifySensitiveArtifact(path), null, path);
  }
});

test("detects real databases, exports, backups, and environment files", () => {
  const blocked = [
    ".env",
    ".env.local",
    "deploy/.env",
    "deploy/.env.production",
    ".env.production",
    "app.env",
    "app.env.production",
    "deploy/app.env",
    "oauth2-proxy.cfg",
    "deploy/oauth2-proxy.cfg",
    "data/app.sqlite",
    "data/app.sqlite-wal",
    "local.db",
    "local.db-shm",
    "calendar.ics",
    "exports/private-calendar.ics",
    "logs/app.log",
    "tmp/runtime.log",
    "id_rsa",
    "id_ed25519",
    "secrets/private.pem",
    "vapid.key",
    "certificate.p12",
    "client.pfx",
    "exports/report-2026-06.pdf",
    "report.csv",
    "release.tar.gz",
    "release.tgz",
    "release.zip",
    "backups/backup.json",
    "secrets/credentials.txt",
    "betreuungskalender-backup-2026-06-07.json",
    "betreuungskalender-transfer-2026-08-24.json",
    "backup-2026-06-07.json",
    "family.backup.json",
    "care.export.json"
  ];

  for (const path of blocked) {
    assert.notEqual(classifySensitiveArtifact(path), null, path);
  }
});

test("does not classify ordinary code by generic backup or export words", () => {
  const ordinaryFiles = [
    "src/lib/exportHelpers.ts",
    "scripts/backupRotation.js",
    "src/pages/ExportPage.tsx",
    "notes/backup-plan.md"
  ];

  for (const path of ordinaryFiles) {
    assert.equal(classifySensitiveArtifact(path), null, path);
  }
});

test("allows reviewed image locations and warns for malformed or unexpected images", () => {
  const allowed = [
    "docs/assets/screenshots/dashboard-desktop.png",
    "docs/assets/screenshots/calendar-desktop.jpg",
    "docs/assets/screenshots/entry-mobile.jpeg",
    "docs/assets/screenshots/report.webp"
  ];
  const icons = [
    "public/icons/app-icon.svg",
    "public/icons/app-icon-192.png",
    "public/icons/app-icon-512.png",
    "public/icons/apple-touch-icon.png",
    "public/icons/favicon-32.png"
  ];
  const visualBaselines = [
    "e2e/appearance.spec.ts-snapshots/dark-dashboard-visual-390-linux.png",
    "e2e/appearance.spec.ts-snapshots/light-entry-validation-visual-1920-darwin.png",
    "e2e/visual-regression.spec.ts-snapshots/calendar-visual-320-linux.png",
    "e2e/visual-regression.spec.ts-snapshots/navigation-collapsed-popover-visual-1440-darwin.png"
  ];
  const suspicious = [
    "dashboard.png",
    "public/private-calendar.jpg",
    "exports/scan.jpeg",
    "tmp/report.webp",
    "e2e/mobile-layout.spec.ts-snapshots/calendar-visual-390-linux.png",
    "e2e/visual-regression.spec.ts-snapshots/calendar.png",
    "e2e/visual-regression.spec.ts-snapshots/calendar-visual-390-win32.png",
    "e2e/visual-regression.spec.ts-snapshots/calendar-visual-390-linux.jpg",
    "e2e/visual-regression.spec.ts-snapshots/Calendar-visual-390-linux.png"
  ];

  for (const path of allowed) {
    assert.equal(isImageOutsideScreenshotDirectory(path), false, path);
  }
  for (const path of icons) {
    assert.equal(isImageOutsideScreenshotDirectory(path), false, path);
  }
  for (const path of visualBaselines) {
    assert.equal(isImageOutsideScreenshotDirectory(path), false, path);
  }
  for (const path of suspicious) {
    assert.equal(isImageOutsideScreenshotDirectory(path), true, path);
  }
});

test("rejects a syntactically valid but unreferenced visual baseline", () => {
  assert.equal(
    isImageOutsideScreenshotDirectory(
      "e2e/visual-regression.spec.ts-snapshots/notifications-visual-390-linux.png"
    ),
    true
  );
});

test("reports exact missing gitignore safety rules", () => {
  const complete = REQUIRED_GITIGNORE_RULES.join("\n");
  assert.deepEqual(findMissingGitignoreRules(complete), []);
  assert.deepEqual(
    findMissingGitignoreRules(complete.replace("\nbackup-*.json\n", "\n")),
    ["backup-*.json"]
  );
});

test("reports exact missing dockerignore safety rules", () => {
  const complete = REQUIRED_DOCKERIGNORE_RULES.join("\n");
  assert.deepEqual(findMissingDockerignoreRules(complete), []);
  assert.deepEqual(
    findMissingDockerignoreRules(complete.replace("test-results\n", "")),
    ["test-results"]
  );
});

test("validates SemVer versions", () => {
  assert.equal(isValidSemver("0.1.0"), true);
  assert.equal(isValidSemver("1.2.3-beta.1+build.9"), true);
  assert.equal(isValidSemver("01.2.3"), false);
  assert.equal(isValidSemver("1.2"), false);
});

test("derives release tag and release notes path from the package version", () => {
  assert.equal(releaseTagForVersion("0.3.0"), "v0.3.0");
  assert.equal(
    releaseNotesPathForVersion("0.3.0"),
    "docs/release-notes/v0.3.0.md"
  );
});

test("requires dated changelog entries for the package version", () => {
  assert.equal(
    hasChangelogRelease("## [0.3.0] - 2026-06-12\n", "0.3.0"),
    true
  );
  assert.equal(
    hasChangelogRelease("## [0.3.0] - YYYY-MM-DD\n", "0.3.0"),
    false
  );
  assert.equal(
    hasChangelogRelease("## [0.2.0] - 2026-05-01\n", "0.3.0"),
    false
  );
});

test("requires release notes to identify the matching tag", () => {
  assert.equal(
    hasReleaseNotesHeading("# v0.3.0 - SQLite persistence\n", "0.3.0"),
    true
  );
  assert.equal(
    hasReleaseNotesHeading("# Release notes\n", "0.3.0"),
    false
  );
});

test("requires the README latest release link to match the package version", () => {
  assert.equal(
    hasReadmeReleaseLink(
      "- Latest published release: [v1.15.1](docs/release-notes/v1.15.1.md)",
      "1.15.1"
    ),
    true
  );
  assert.equal(
    hasReadmeReleaseLink(
      "- Latest published release: [v1.15.0](docs/release-notes/v1.15.0.md)",
      "1.15.1"
    ),
    false
  );
});

test("defines the local security baseline script", () => {
  const packageJson = JSON.parse(readFileSync(resolve("package.json"), "utf8"));
  const script = packageJson.scripts["security:check"];

  assert.match(script, /npm audit --audit-level=high/);
  assert.match(script, /npm run test:security-runtime/);
  assert.match(script, /npm run release:check/);
});

test("allows only required dependency install scripts", () => {
  const packageJson = JSON.parse(readFileSync(resolve("package.json"), "utf8"));

  assert.deepEqual(packageJson.allowScripts, {
    "better-sqlite3": false,
    "core-js": false,
    esbuild: true,
    fsevents: false
  });
});

test("pins the required Node and npm versions in Node-based GitHub workflows", () => {
  const approvedSetupNodeStep =
    "- uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0";
  const workflowPaths = [
    ".github/workflows/ci.yml",
    ".github/workflows/container.yml",
    ".github/workflows/release.yml",
    ".github/workflows/publish-release-image.yml"
  ];

  for (const workflowPath of workflowPaths) {
    const workflow = readFileSync(resolve(workflowPath), "utf8");
    const lines = workflow.split(/\r?\n/u);
    const setupNodeIndexes = lines.flatMap((line, index) =>
      line.includes("actions/setup-node@") ? [index] : []
    );

    assert.ok(setupNodeIndexes.length > 0, `${workflowPath} must configure Node.js`);
    for (const setupNodeIndex of setupNodeIndexes) {
      assert.equal(
        lines[setupNodeIndex]?.trim(),
        approvedSetupNodeStep,
        `${workflowPath} must use the reviewed setup-node revision`
      );
      const nextStep = lines
        .slice(setupNodeIndex + 1)
        .find((line) => /^\s*-\s+(?:uses|run|name):/u.test(line));
      assert.equal(
        nextStep?.trim(),
        "- run: npm install --global npm@12.2.3",
        `${workflowPath} must pin npm 12.2.3 immediately after every setup-node step`
      );
    }
  }

  for (const workflowPath of workflowPaths.filter((path) => !path.endsWith("release.yml"))) {
    const workflow = readFileSync(resolve(workflowPath), "utf8");
    assert.match(workflow, /node-version: 26\.14\.0/u);
    assert.doesNotMatch(workflow, /node-version: 24\.22\.1/u);
  }

  const releaseWorkflow = readFileSync(resolve(".github/workflows/release.yml"), "utf8");
  assert.match(releaseWorkflow, /name: Node 24 rollback compatibility/u);
  assert.match(releaseWorkflow, /node-version: 26\.14\.0/u);
  assert.match(releaseWorkflow, /node-version: 24\.22\.1/u);
  for (const command of [
    "npm run typecheck",
    "npm run build",
    "npm test",
    "node dist-server/server/index.js",
    "node scripts/backup.js",
    "node scripts/restore-check.js"
  ]) {
    assert.match(releaseWorkflow, new RegExp(command.replaceAll(".", "\\."), "u"));
  }
});

test("reads environment values from release examples", () => {
  assert.equal(parseEnvValue("TRUST_PROXY_AUTH=false\n", "TRUST_PROXY_AUTH"), "false");
  assert.equal(parseEnvValue("  TRUST_PROXY_AUTH=true\n", "TRUST_PROXY_AUTH"), "true");
  assert.equal(parseEnvValue("OTHER=value\n", "TRUST_PROXY_AUTH"), undefined);
});

test("detects whether direct Compose publishes the app port", () => {
  const directCompose = readFileSync(resolve("deploy", "compose.yml"), "utf8");

  assert.equal(composePublishesAppPort(directCompose), true);
});

test("direct Compose example does not trust proxy identity headers", () => {
  const packageJson = JSON.parse(readFileSync(resolve("package.json"), "utf8"));
  const envExample = readFileSync(resolve(".env.example"), "utf8");
  const directCompose = readFileSync(resolve("deploy", "compose.yml"), "utf8");
  const testingCompose = readFileSync(resolve("deploy", "compose.testing.yml"), "utf8");
  const productionCompose = readFileSync(resolve("deploy", "compose.production.yml"), "utf8");
  const imagePromotionDocs = readFileSync(resolve("docs", "image-promotion.md"), "utf8");
  const promoteTestingWorkflow = readFileSync(
    resolve(".github", "workflows", "promote-testing.yml"),
    "utf8"
  );
  const publishReleaseImageWorkflow = readFileSync(
    resolve(".github", "workflows", "publish-release-image.yml"),
    "utf8"
  );
  const promoteProductionWorkflow = readFileSync(
    resolve(".github", "workflows", "promote-production.yml"),
    "utf8"
  );
  const dockerfile = readFileSync(resolve("Dockerfile"), "utf8");
  const releaseDockerfile = readFileSync(resolve("Dockerfile.release"), "utf8");
  const nativeInstallDocs = readFileSync(
    resolve("docs", "native-oidc-keycloak-podman.md"),
    "utf8"
  );

  assert.equal(composePublishesAppPort(directCompose), true);
  assert.equal(parseEnvValue(envExample, "APP_RELEASE_VERSION"), packageJson.version);
  assert.equal(parseEnvValue(envExample, "APP_RELEASE_DIR")?.endsWith(`/v${packageJson.version}`), true);
  assert.equal(parseEnvValue(envExample, "TRUST_PROXY_AUTH"), "false");
  const dockerBuildImage =
    /^FROM (node:26\.14\.0-bookworm-slim@sha256:[0-9a-f]{64}) AS build$/mu.exec(dockerfile)?.[1];
  const releaseBuildImage =
    /^FROM (node:26\.14\.0-bookworm-slim@sha256:[0-9a-f]{64}) AS production-deps$/mu.exec(
      releaseDockerfile
    )?.[1];
  const dockerRuntimeImage =
    /^FROM (gcr\.io\/distroless\/nodejs26-debian13:nonroot@sha256:[0-9a-f]{64}) AS runtime$/mu.exec(
      dockerfile
    )?.[1];
  const releaseRuntimeImage =
    /^FROM (gcr\.io\/distroless\/nodejs26-debian13:nonroot@sha256:[0-9a-f]{64}) AS runtime$/mu.exec(
      releaseDockerfile
    )?.[1];
  assert.ok(dockerBuildImage);
  assert.equal(releaseBuildImage, dockerBuildImage);
  assert.ok(dockerRuntimeImage);
  assert.equal(releaseRuntimeImage, dockerRuntimeImage);
  assert.match(dockerfile, /npm install -g npm@12\.2\.3/);
  assert.match(releaseDockerfile, /npm install -g npm@12\.2\.3/);
  assert.doesNotMatch(`${dockerfile}\n${releaseDockerfile}`, /CMD \["npm", "run", "start"\]/);
  assert.match(`${dockerfile}\n${releaseDockerfile}`, /CMD \["dist-server\/server\/index\.js"\]/);
  assert.match(
    `${dockerfile}\n${releaseDockerfile}`,
    /CMD \["\/nodejs\/bin\/node", "scripts\/healthcheck\.js"\]/
  );
  assert.match(nativeInstallDocs, /AUTH_MODE=native-oidc/);
  assert.match(nativeInstallDocs, /TRUST_PROXY_AUTH=false/);
  assert.match(nativeInstallDocs, /OIDC_REQUIRE_ROLE_CLAIM=true/);
  assert.match(nativeInstallDocs, /https:\/\/app\.example\.net\/auth\/callback/);
  assert.match(nativeInstallDocs, /tokens, session cookies/);

  assert.match(testingCompose, /ghcr\.io\/hackepeter87\/betreuungskalender:testing/);
  assert.match(productionCompose, /ghcr\.io\/hackepeter87\/betreuungskalender:production/);
  assert.doesNotMatch(`${testingCompose}\n${productionCompose}`, /APP_RELEASE_DIR|APP_RELEASE_VERSION|\n    build:/);
  assert.match(imagePromotionDocs, /deploy\/compose\.testing\.yml/);
  assert.match(imagePromotionDocs, /deploy\/compose\.production\.yml/);
  assert.match(imagePromotionDocs, /latest.*production promotion workflow/s);
  assert.match(imagePromotionDocs, /app\.testing\.example\.net/);
  assert.match(promoteTestingWorkflow, /docker buildx imagetools create/);
  assert.match(promoteTestingWorkflow, /--prefer-index=false/);
  assert.match(promoteTestingWorkflow, /target_ref=.*:testing/);
  assert.match(promoteProductionWorkflow, /environment: production/);
  assert.match(promoteProductionWorkflow, /--prefer-index=false/);
  assert.match(promoteProductionWorkflow, /production_ref=.*:production/);
  assert.match(promoteProductionWorkflow, /latest_ref=.*:latest/);
  assert.match(promoteProductionWorkflow, /--tag "\$\{\{ steps\.release\.outputs\.latest_ref \}\}"/);
  assert.doesNotMatch(publishReleaseImageWorkflow, /tags\+=.*:latest/);
});
