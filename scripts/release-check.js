import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

export const REQUIRED_BUILD_IMAGE =
  "node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f";
export const REQUIRED_RUNTIME_IMAGE =
  "gcr.io/distroless/nodejs26-debian13:nonroot@sha256:98f3e55809fbef854a14bbcfc7a83e70906ff818643b60ff1c997a1c9ff49ac9";

export const REQUIRED_GITIGNORE_RULES = [
  ".env",
  ".env.*",
  "!.env.example",
  "app.env",
  "app.env.*",
  "!deploy/app.env.demo.example",
  "/data/",
  "/backups/",
  "/exports/",
  "/secrets/",
  "/logs/",
  "/tmp/",
  "*.sqlite",
  "*.sqlite-*",
  "*.db",
  "*.db-*",
  "*.ics",
  "*.log",
  "*.pem",
  "*.key",
  "*.p12",
  "*.pfx",
  "*.pdf",
  "*.csv",
  "*.tar.gz",
  "*.tgz",
  "*.zip",
  "betreuungskalender-backup-*.json",
  "betreuungskalender-transfer-*.json",
  "backup-*.json",
  "*.backup.json",
  "*.export.json",
  "playwright-report/",
  "test-results/",
  "blob-report/"
];

export const REQUIRED_DOCKERIGNORE_RULES = [
  "node_modules",
  ".git",
  ".env",
  ".env.*",
  "!.env.example",
  "app.env",
  "app.env.*",
  "!deploy/app.env.demo.example",
  "data",
  "backups",
  "exports",
  "secrets",
  "logs",
  "tmp",
  "test-results",
  "playwright-report",
  "blob-report",
  "*.sqlite",
  "*.sqlite-*",
  "*.db",
  "*.db-*",
  "*.ics",
  "*.log",
  "*.pem",
  "*.key",
  "*.p12",
  "*.pfx",
  "*.pdf",
  "*.csv",
  "*.tar.gz",
  "*.tgz",
  "*.zip",
  "betreuungskalender-backup-*.json",
  "betreuungskalender-transfer-*.json",
  "backup-*.json",
  "*.backup.json",
  "*.export.json"
];

const ALLOWED_PATHS = new Set([
  ".env.example",
  "deploy/app.env.demo.example",
  "e2e/fixtures/external-calendar.ics",
  "e2e/fixtures/external-calendar-replacement.ics",
  "scripts/backup.js",
  "scripts/release-check.js",
  "src/lib/export.ts",
  "src/components/MobileExportNotice.tsx",
  "src/pages/BackupPage.tsx"
]);

const CRITICAL_PROJECT_PATHS = [
  "package.json",
  "package-lock.json",
  "README.md",
  "LICENSE",
  "compliance/assets.json",
  "compliance/license-policy.json",
  "docs/backup-restore.md",
  "docs/native-oidc-keycloak-podman.md",
  "docs/image-promotion.md",
  "docs/deployment-helm.md",
  "docs/adr/0006-kubernetes-helm-deployment.md",
  "docs/release.md",
  "docs/third-party-software.md",
  "scripts/release-archive.js",
  "deploy/compose.yml",
  "deploy/compose.postgres.yml",
  "deploy/postgres/init/001-create-application-role.sh",
  "deploy/compose.testing.yml",
  "deploy/compose.production.yml",
  "deploy/app.env.demo.example",
  "server/migrations/001_initial_schema.sql",
  ".github/workflows/ci.yml",
  ".github/workflows/container.yml",
  ".github/workflows/release.yml",
  ".github/workflows/publish-release-image.yml",
  ".github/workflows/publish-release-chart.yml",
  ".github/workflows/promote-testing.yml",
  ".github/workflows/promote-production.yml",
  "compliance/vulnerability-exceptions.json",
  ".github/actions/validate-container/action.yml",
  "charts/betreuungskalender/Chart.yaml",
  "charts/betreuungskalender/values.yaml",
  "charts/betreuungskalender/values.schema.json",
  "charts/betreuungskalender/README.md",
  ".env.example"
];

const SEMVER_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|[a-zA-Z-][0-9a-zA-Z-]*))*)?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$/;
const SCREENSHOT_DIRECTORY = "docs/assets/screenshots/";
const PUBLIC_ICON_DIRECTORY = "public/icons/";
const IMAGE_PATTERN = /\.(?:png|jpe?g|webp)$/i;
const REVIEWED_VISUAL_BASELINE_PATTERN =
  /^(?<directory>e2e\/(?:appearance|visual-regression)\.spec\.ts-snapshots\/)(?<stem>[a-z0-9]+(?:-[a-z0-9]+)*)-visual-(?:320|390|768|1280|1440|1920)-(?:darwin|linux)\.png$/;
// Keep this map aligned with the committed generated baseline state. Filename shape alone is not sufficient.
const REVIEWED_VISUAL_BASELINE_STEMS = new Map([
  [
    "e2e/appearance.spec.ts-snapshots/",
    new Set([
      "dark-calendar",
      "dark-dashboard",
      "dark-entry-validation",
      "dark-report",
      "dark-settings",
      "light-entry-validation"
    ])
  ],
  [
    "e2e/visual-regression.spec.ts-snapshots/",
    new Set([
      "backup",
      "calendar",
      "dashboard",
      "navigation-collapsed",
      "navigation-collapsed-popover",
      "navigation-more-open",
      "navigation-open",
      "report",
      "settings"
    ])
  ]
]);

function normalizePath(filePath) {
  return filePath.replaceAll("\\", "/").replace(/^\.\/+/, "");
}

export function classifySensitiveArtifact(filePath) {
  const normalized = normalizePath(filePath);
  const lower = normalized.toLowerCase();
  const fileName = basename(lower);

  if (ALLOWED_PATHS.has(normalized) || normalized.startsWith("docs/")) {
    return null;
  }

  if (
    fileName === ".env" ||
    (fileName.startsWith(".env.") && fileName !== ".env.example") ||
    fileName === "app.env" ||
    (fileName.startsWith("app.env.") && fileName !== "app.env.demo.example")
  ) {
    return "environment file";
  }
  if (
    lower.startsWith("data/") ||
    lower.startsWith("backups/") ||
    lower.startsWith("exports/") ||
    lower.startsWith("secrets/") ||
    lower.startsWith("logs/") ||
    lower.startsWith("tmp/")
  ) {
    return "file in a local data, backup, export, secrets, logs, or tmp directory";
  }
  if (/\.sqlite(?:$|-)/i.test(lower)) {
    return "SQLite database or sidecar file";
  }
  if (/\.db(?:$|-)/i.test(lower)) {
    return "database or sidecar file";
  }
  if (/\.ics$/i.test(lower)) {
    return "local calendar file";
  }
  if (fileName === "oauth2-proxy.cfg") {
    return "legacy authentication proxy configuration file";
  }
  if (
    fileName === "id_rsa" ||
    fileName === "id_ed25519" ||
    /\.(?:pem|key|p12|pfx)$/i.test(lower)
  ) {
    return "private key, certificate, or token material";
  }
  if (/\.log$/i.test(lower)) {
    return "log file";
  }
  if (/\.pdf$/i.test(lower)) {
    return "PDF export";
  }
  if (/\.csv$/i.test(lower)) {
    return "CSV export";
  }
  if (/\.(?:tar\.gz|tgz|zip)$/i.test(lower)) {
    return "local archive artifact";
  }
  if (
    /^betreuungskalender-backup-.*\.json$/i.test(fileName) ||
    /^betreuungskalender-transfer-.*\.json$/i.test(fileName) ||
    /^backup-.*\.json$/i.test(fileName) ||
    /\.backup\.json$/i.test(fileName) ||
    /\.export\.json$/i.test(fileName)
  ) {
    return "JSON backup or export";
  }

  return null;
}

export function isImageOutsideScreenshotDirectory(filePath) {
  const normalized = normalizePath(filePath);
  const lower = normalized.toLowerCase();
  const baselineMatch = REVIEWED_VISUAL_BASELINE_PATTERN.exec(normalized);
  const isReviewedVisualBaseline =
    baselineMatch !== null &&
    REVIEWED_VISUAL_BASELINE_STEMS.get(baselineMatch.groups.directory)?.has(
      baselineMatch.groups.stem
    ) === true;
  return (
    IMAGE_PATTERN.test(normalized) &&
    !lower.startsWith(SCREENSHOT_DIRECTORY) &&
    !lower.startsWith(PUBLIC_ICON_DIRECTORY) &&
    !isReviewedVisualBaseline
  );
}

export function findMissingGitignoreRules(content) {
  return findMissingRules(content, REQUIRED_GITIGNORE_RULES);
}

export function findMissingDockerignoreRules(content) {
  return findMissingRules(content, REQUIRED_DOCKERIGNORE_RULES);
}

function findMissingRules(content, requiredRules) {
  const rules = new Set(
    content
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
  );
  return requiredRules.filter((rule) => !rules.has(rule));
}

export function isValidSemver(version) {
  return typeof version === "string" && SEMVER_PATTERN.test(version);
}

export function releaseTagForVersion(version) {
  return `v${version}`;
}

export function releaseNotesPathForVersion(version) {
  return `docs/release-notes/${releaseTagForVersion(version)}.md`;
}

export function helmChartAppVersion(content) {
  return content.match(/^appVersion:\s*["']?([^"'\s]+)["']?\s*$/m)?.[1];
}

export function releaseWorkflowUsesArchiveBuilder(content) {
  let workflow;
  try {
    workflow = parseYaml(content);
  } catch {
    return false;
  }
  const steps = workflow?.jobs?.artifact?.steps;
  if (!Array.isArray(steps)) return false;
  const builderIndexes = steps.flatMap((step, index) =>
    step?.name === "Create runtime archive" ? [index] : []
  );
  if (builderIndexes.length !== 1) return false;
  const builderIndex = builderIndexes[0];
  const builderStep = steps[builderIndex];
  const uploadStep = steps[builderIndex + 1];
  if (typeof builderStep?.run !== "string" || typeof uploadStep?.uses !== "string") return false;
  const command = builderStep.run.trim().replace(/\s+/gu, " ");
  const uploadPaths = typeof uploadStep.with?.path === "string"
    ? new Set(uploadStep.with.path.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean))
    : new Set();
  return command ===
    'node scripts/release-archive.js "betreuungskalender-${GITHUB_REF_NAME}.tar.gz" "${GITHUB_REF_NAME}"' &&
    uploadStep.uses.startsWith("actions/upload-artifact@") &&
    uploadStep.with?.["if-no-files-found"] === "error" &&
    uploadPaths.has("betreuungskalender-${{ github.ref_name }}.tar.gz") &&
    uploadPaths.has("betreuungskalender-${{ github.ref_name }}.tar.gz.sha256");
}

export function releaseWorkflowPublishesHelmChart(content) {
  const required = [
    "packages: write",
    "helm package charts/betreuungskalender",
    'helm push "$chart_package" "oci://${CHART_REPOSITORY}"',
    'helm pull "oci://${CHART_REPOSITORY}/${CHART_NAME}"',
    'expected_app_version="${RELEASE_TAG#v}"'
  ];
  return required.every((fragment) => content.includes(fragment));
}

export function hasChangelogRelease(content, version) {
  const escapedVersion = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^## \\[${escapedVersion}\\] - \\d{4}-\\d{2}-\\d{2}$`,
    "m"
  ).test(content);
}

export function hasReleaseNotesHeading(content, version) {
  const escapedVersion = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^# v${escapedVersion}(?:\\s|$)`, "m").test(content);
}

export function hasReadmeReleaseLink(content, version) {
  const tag = releaseTagForVersion(version);
  return content.includes(
    `Latest published release: [${tag}](docs/release-notes/${tag}.md)`
  );
}

export function parseEnvValue(content, key) {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = content.match(new RegExp(`^\\s*${escapedKey}=(.*)$`, "m"));
  return match ? match[1].trim() : undefined;
}

export function composePublishesAppPort(composeContent) {
  const lines = composeContent.split(/\r?\n/);
  const serviceStart = lines.findIndex((line) => line === "  betreuungskalender:");
  if (serviceStart === -1) return false;
  const serviceEnd = lines.findIndex((line, index) =>
    index > serviceStart && /^  [A-Za-z0-9_-]+:$/.test(line)
  );
  const service = lines.slice(serviceStart, serviceEnd === -1 ? undefined : serviceEnd);
  return service.some((line) => line === "    ports:");
}

function parseArguments(argv) {
  const supported = new Set(["--strict", "--build", "--lint", "--test", "--all", "--tag"]);
  const unknown = argv.filter((argument) => argument.startsWith("-") && !supported.has(argument));
  return {
    strict: argv.includes("--strict"),
    build: argv.includes("--build") || argv.includes("--all"),
    lint: argv.includes("--lint") || argv.includes("--all"),
    test: argv.includes("--test") || argv.includes("--all"),
    tag: argv.includes("--tag"),
    unknown
  };
}

function runGit(args, cwd) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    shell: false
  });
}

function runNpmScript(scriptName, cwd) {
  console.log(`\n> npm run ${scriptName}`);
  return spawnSync("npm", ["run", scriptName], {
    cwd,
    stdio: "inherit",
    shell: false
  });
}

function splitNullOutput(output = "") {
  return output.split("\0").filter(Boolean);
}

function formatArtifactList(artifacts) {
  return artifacts.map(({ path, reason }) => `  - ${path} (${reason})`);
}

function warnAboutImages(files, report) {
  for (const path of files.filter(isImageOutsideScreenshotDirectory)) {
    report.warn(
      `Image file outside reviewed documentation, icon, or visual-baseline locations: ${path}`,
      ["  Please verify that it contains no personal data."]
    );
  }
}

function createReport(strict) {
  const items = [];
  return {
    pass(label, details = []) {
      items.push({ status: "PASS", label, details });
    },
    warn(label, details = [], strictFailure = false) {
      items.push({
        status: strict && strictFailure ? "FAIL" : "WARN",
        label,
        details
      });
    },
    fail(label, details = []) {
      items.push({ status: "FAIL", label, details });
    },
    hasFailures() {
      return items.some((item) => item.status === "FAIL");
    },
    print() {
      const failed = items.some((item) => item.status === "FAIL");
      console.log(`\nRelease check ${failed ? "failed" : "summary"}:`);
      for (const item of items) {
        console.log(`[${item.status}] ${item.label}`);
        for (const detail of item.details) console.log(detail);
      }
      if (failed) {
        console.log("\nResolve all [FAIL] items before creating a release.");
      }
    }
  };
}

function checkPackageVersion(packageJson, report) {
  if (!isValidSemver(packageJson.version)) {
    report.fail("package.json must contain a valid SemVer version");
    return null;
  }
  report.pass(`package.json version: ${packageJson.version}`);
  return packageJson.version;
}

function checkReleaseMetadata(cwd, packageJson, version, report) {
  if (!version) return;

  const installScriptPolicy = packageJson.allowScripts;
  if (
    installScriptPolicy?.["better-sqlite3"] !== false ||
    installScriptPolicy?.esbuild !== true ||
    installScriptPolicy?.["core-js"] !== false ||
    installScriptPolicy?.fsevents !== false ||
    Object.values(installScriptPolicy).some((allowed) => typeof allowed !== "boolean")
  ) {
    report.fail(
      "package.json must explicitly allow required native build scripts and deny optional scripts"
    );
  } else {
    report.pass("dependency install scripts use an explicit allowlist");
  }

  const packageLockPath = resolve(cwd, "package-lock.json");
  try {
    const packageLock = JSON.parse(readFileSync(packageLockPath, "utf8"));
    const lockVersions = [
      packageLock.version,
      packageLock.packages?.[""]?.version
    ].filter(Boolean);
    if (
      lockVersions.length < 2 ||
      lockVersions.some((lockVersion) => lockVersion !== packageJson.version)
    ) {
      report.fail("package-lock.json version must match package.json");
    } else {
      report.pass(`package-lock.json version: ${packageJson.version}`);
    }
  } catch {
    report.fail("package-lock.json could not be read");
  }

  const changelogPath = resolve(cwd, "CHANGELOG.md");
  try {
    const changelog = readFileSync(changelogPath, "utf8");
    if (hasChangelogRelease(changelog, version)) {
      report.pass(`CHANGELOG.md contains release ${version}`);
    } else {
      report.fail(`CHANGELOG.md is missing a dated ${version} release heading`);
    }
  } catch {
    report.fail("CHANGELOG.md could not be read");
  }

  const notesPath = releaseNotesPathForVersion(version);
  try {
    const releaseNotes = readFileSync(resolve(cwd, notesPath), "utf8");
    if (hasReleaseNotesHeading(releaseNotes, version)) {
      report.pass(`${notesPath} matches version ${version}`);
    } else {
      report.fail(`${notesPath} must start with a v${version} heading`);
    }
  } catch {
    report.fail(`${notesPath} could not be read`);
  }

  try {
    const readme = readFileSync(resolve(cwd, "README.md"), "utf8");
    if (hasReadmeReleaseLink(readme, version)) {
      report.pass(`README.md links to v${version} release notes`);
    } else {
      report.fail(`README.md latest release link must reference v${version}`);
    }
  } catch {
    report.fail("README.md could not be read");
  }
}

function checkDeploymentExamples(cwd, version, report) {
  let envExample;
  let compose;
  let testingCompose;
  let productionCompose;
  let dockerfile;
  let releaseDockerfile;
  let nativeInstallDocs;
  let imagePromotionDocs;
  let promoteTestingWorkflow;
  let publishReleaseImageWorkflow;
  let publishReleaseChartWorkflow;
  let promoteProductionWorkflow;
  try {
    envExample = readFileSync(resolve(cwd, ".env.example"), "utf8");
    compose = readFileSync(resolve(cwd, "deploy", "compose.yml"), "utf8");
    testingCompose = readFileSync(resolve(cwd, "deploy", "compose.testing.yml"), "utf8");
    productionCompose = readFileSync(resolve(cwd, "deploy", "compose.production.yml"), "utf8");
    dockerfile = readFileSync(resolve(cwd, "Dockerfile"), "utf8");
    releaseDockerfile = readFileSync(resolve(cwd, "Dockerfile.release"), "utf8");
    nativeInstallDocs = readFileSync(
      resolve(cwd, "docs", "native-oidc-keycloak-podman.md"),
      "utf8"
    );
    imagePromotionDocs = readFileSync(
      resolve(cwd, "docs", "image-promotion.md"),
      "utf8"
    );
    promoteTestingWorkflow = readFileSync(
      resolve(cwd, ".github", "workflows", "promote-testing.yml"),
      "utf8"
    );
    publishReleaseImageWorkflow = readFileSync(
      resolve(cwd, ".github", "workflows", "publish-release-image.yml"),
      "utf8"
    );
    publishReleaseChartWorkflow = readFileSync(
      resolve(cwd, ".github", "workflows", "publish-release-chart.yml"),
      "utf8"
    );
    promoteProductionWorkflow = readFileSync(
      resolve(cwd, ".github", "workflows", "promote-production.yml"),
      "utf8"
    );
  } catch {
    report.fail("release deployment examples could not be read");
    return;
  }

  if (version) {
    const releaseExamples = [[".env.example", envExample]];
    const staleReleaseExamples = releaseExamples.flatMap(([path, content]) => {
      const expectedDirSuffix = `/v${version}`;
      const actualVersion = parseEnvValue(content, "APP_RELEASE_VERSION");
      const actualDir = parseEnvValue(content, "APP_RELEASE_DIR");
      const failures = [];
      if (actualVersion !== version) {
        failures.push(`  - ${path}: APP_RELEASE_VERSION=${actualVersion ?? "<missing>"}`);
      }
      if (!actualDir?.endsWith(expectedDirSuffix)) {
        failures.push(`  - ${path}: APP_RELEASE_DIR=${actualDir ?? "<missing>"}`);
      }
      return failures;
    });
    if (staleReleaseExamples.length) {
      report.fail(
        "release environment examples must match package.json version",
        staleReleaseExamples
      );
    } else {
      report.pass("release environment examples match package.json version");
    }
  }

  const trustProxyAuth = parseEnvValue(envExample, "TRUST_PROXY_AUTH");
  if (composePublishesAppPort(compose) && trustProxyAuth === "true") {
    report.fail(
      ".env.example must not enable trusted proxy auth for directly published compose.yml",
      [
        "  - deploy/compose.yml publishes the app service with ports:",
        "  - TRUST_PROXY_AUTH=true may only be used when direct app access is blocked by a separately managed trusted proxy."
      ]
    );
    return;
  }
  report.pass("direct Compose example does not trust proxy identity headers");

  if (!releaseWorkflowPublishesHelmChart(publishReleaseChartWorkflow)) {
    report.fail("release workflow must publish and anonymously verify the versioned Helm OCI chart");
  } else {
    report.pass("release workflow publishes the versioned Helm OCI chart to GHCR");
  }

  const dockerfiles = `${dockerfile}\n${releaseDockerfile}`;
  const dockerBuildImage =
    /^FROM (\S+) AS build$/mu.exec(dockerfile)?.[1];
  const releaseBuildImage =
    /^FROM (\S+) AS production-deps$/mu.exec(releaseDockerfile)?.[1];
  const dockerRuntimeImage =
    /^FROM (\S+) AS runtime$/mu.exec(dockerfile)?.[1];
  const releaseRuntimeImage =
    /^FROM (\S+) AS runtime$/mu.exec(releaseDockerfile)?.[1];
  const runtimeStages = [dockerfile, releaseDockerfile].map((content) =>
    content.slice(content.lastIndexOf(" AS runtime"))
  );
  if (
    dockerBuildImage !== REQUIRED_BUILD_IMAGE ||
    dockerBuildImage !== releaseBuildImage ||
    dockerRuntimeImage !== REQUIRED_RUNTIME_IMAGE ||
    dockerRuntimeImage !== releaseRuntimeImage ||
    !dockerfile.includes("npm install -g npm@12.2.3") ||
    !releaseDockerfile.includes("npm install -g npm@12.2.3")
  ) {
    report.fail(
      "Dockerfiles must use matching digest-pinned Node.js 26.15.0 build and minimal runtime images"
    );
  } else if (
    runtimeStages.some((stage) => stage.includes("npm install") || stage.includes("bookworm-slim")) ||
    dockerfiles.includes('CMD ["npm", "run", "start"]') ||
    !dockerfiles.includes('CMD ["dist-server/server/index.js"]') ||
    !dockerfiles.includes('CMD ["/nodejs/bin/node", "scripts/healthcheck.js"]')
  ) {
    report.fail(
      "Runtime stages must exclude npm and start the server and healthcheck directly with Node.js"
    );
  } else {
    report.pass("Dockerfiles use a pinned minimal Node.js 26 runtime without npm");
  }

  const nativeInstallRequired = [
    "AUTH_MODE=native-oidc",
    "TRUST_PROXY_AUTH=false",
    "OIDC_REQUIRE_ROLE_CLAIM=true",
    "https://app.example.net/auth/callback",
    "tokens, session cookies"
  ];
  const missingInstallDocs = nativeInstallRequired.filter(
    (text) => !nativeInstallDocs.includes(text)
  );
  if (missingInstallDocs.length) {
    report.fail(
      "native OIDC install docs are missing required safety examples",
      missingInstallDocs.map((text) => `  - ${text}`)
    );
  } else {
    report.pass("native OIDC install docs include safe production defaults");
  }

  const imagePromotionRequired = [
    "deploy/compose.testing.yml",
    "deploy/compose.production.yml",
    "latest",
    "updated only by the production promotion workflow",
    "app.testing.example.net",
    "podman-compose --env-file app.env -f compose.yml pull",
    "runtime-verify.js --expected-version X.Y.Z"
  ];
  const missingImageDocs = imagePromotionRequired.filter(
    (text) => !imagePromotionDocs.includes(text)
  );
  if (missingImageDocs.length) {
    report.fail(
      "image promotion docs are missing required channel and validation examples",
      missingImageDocs.map((text) => `  - ${text}`)
    );
  } else {
    report.pass("image promotion docs define testing and production channels");
  }

  const imageComposeContent = `${testingCompose}\n${productionCompose}`;
  if (
    imageComposeContent.includes("APP_RELEASE_DIR") ||
    imageComposeContent.includes("APP_RELEASE_VERSION") ||
    imageComposeContent.includes("\n    build:")
  ) {
    report.fail(
      "image Compose example must pull promoted images without release archive build settings"
    );
  } else if (
    !testingCompose.includes("ghcr.io/hackepeter87/betreuungskalender:testing") ||
    !productionCompose.includes("ghcr.io/hackepeter87/betreuungskalender:production")
  ) {
    report.fail("image Compose examples must use explicit testing and production tags");
  } else {
    report.pass("image Compose example pulls promoted GHCR tags");
  }

  const promotionWorkflowRequired = [
    "docker buildx imagetools create",
    "--prefer-index=false",
    "ghcr.io",
    ":testing",
    ":production",
    ":latest"
  ];
  const promotionWorkflowContent = `${promoteTestingWorkflow}\n${promoteProductionWorkflow}`;
  const missingPromotionWorkflow = promotionWorkflowRequired.filter(
    (text) => !promotionWorkflowContent.includes(text)
  );
  if (missingPromotionWorkflow.length) {
    report.fail(
      "promotion workflows are missing required GHCR channel operations",
      missingPromotionWorkflow.map((text) => `  - ${text}`)
    );
  } else if (
    publishReleaseImageWorkflow.includes('tags+=$\'\\n\'"${image}:latest"') ||
    publishReleaseImageWorkflow.includes("${image}:latest")
  ) {
    report.fail("release image publication must not update latest; latest is production only");
  } else if (
    !promoteProductionWorkflow.includes("latest_ref=") ||
    !promoteProductionWorkflow.includes("--tag \"${{ steps.release.outputs.latest_ref }}\"")
  ) {
    report.fail("production promotion must update both production and latest tags");
  } else {
    report.pass("promotion workflows retag immutable release images");
  }
}

function checkHelmDeployment(cwd, packageJson, version, report) {
  let chart;
  let values;
  let schema;
  let deployment;
  let chartDocs;
  let deploymentDocs;
  let releaseWorkflow;
  try {
    chart = readFileSync(resolve(cwd, "charts", "betreuungskalender", "Chart.yaml"), "utf8");
    values = readFileSync(resolve(cwd, "charts", "betreuungskalender", "values.yaml"), "utf8");
    schema = readFileSync(
      resolve(cwd, "charts", "betreuungskalender", "values.schema.json"),
      "utf8"
    );
    deployment = readFileSync(
      resolve(cwd, "charts", "betreuungskalender", "templates", "deployment.yaml"),
      "utf8"
    );
    chartDocs = readFileSync(
      resolve(cwd, "charts", "betreuungskalender", "README.md"),
      "utf8"
    );
    deploymentDocs = readFileSync(resolve(cwd, "docs", "deployment-helm.md"), "utf8");
    releaseWorkflow = readFileSync(
      resolve(cwd, ".github", "workflows", "release.yml"),
      "utf8"
    );
  } catch {
    report.fail("Helm chart, documentation, or release integration could not be read");
    return;
  }

  if (!version || helmChartAppVersion(chart) !== version) {
    report.fail(`Helm chart appVersion must match package.json version ${version ?? "<unknown>"}`);
  } else {
    report.pass("Helm chart appVersion matches package.json version");
  }

  const requiredControls = [
    [schema, '"const": 1'],
    [schema, '"const": "Recreate"'],
    [values, "readOnlyRootFilesystem: true"],
    [values, "runAsNonRoot: true"],
    [deployment, "startupProbe:"],
    [deployment, "readinessProbe:"],
    [deployment, "livenessProbe:"],
    [chartDocs, "POSIX file-locking"],
    [deploymentDocs, "cannot reverse database migrations"]
  ];
  const missingControls = requiredControls.filter(([content, text]) => !content.includes(text));
  if (missingControls.length) {
    report.fail(
      "Helm deployment is missing required SQLite or container controls",
      missingControls.map(([, text]) => `  - ${text}`)
    );
  } else {
    report.pass("Helm deployment defines SQLite and non-root container controls");
  }

  if (packageJson.scripts?.["test:helm"] !== "bash scripts/helm-chart-test.sh") {
    report.fail("package.json must define the Helm chart validation script");
  } else if (!releaseWorkflow.includes("npm run test:helm")) {
    report.fail("release workflow must validate the Helm chart before packaging");
  } else if (!releaseWorkflowUsesArchiveBuilder(releaseWorkflow)) {
    report.fail("release workflow must use the verified runtime archive builder exactly once");
  } else {
    report.pass("Helm chart validation and release archive integration are configured");
  }
}

function checkGitRepository(cwd, options, report) {
  const repository = runGit(["rev-parse", "--is-inside-work-tree"], cwd);
  if (repository.status !== 0 || (repository.stdout ?? "").trim() !== "true") {
    report.warn(
      "Git repository checks unavailable",
      ["  - Run the check from inside the release repository."],
      true
    );
    return false;
  }

  const status = runGit(["status", "--porcelain", "--untracked-files=normal"], cwd);
  if (status.status !== 0) {
    report.fail("git status --porcelain failed");
  } else if ((status.stdout ?? "").trim()) {
    report.warn(
      "working tree has uncommitted changes",
      (status.stdout ?? "")
        .trimEnd()
        .split(/\r?\n/)
        .map((line) => `  ${line}`),
      true
    );
  } else {
    report.pass("working tree is clean");
  }

  const trackedResult = runGit(["ls-files", "-z"], cwd);
  if (trackedResult.status !== 0) {
    report.fail("tracked files could not be inspected");
  } else {
    const trackedFiles = splitNullOutput(trackedResult.stdout ?? "");
    const trackedArtifacts = trackedFiles
      .map((path) => ({ path, reason: classifySensitiveArtifact(path) }))
      .filter((artifact) => artifact.reason);
    if (trackedArtifacts.length) {
      report.fail(
        "tracked sensitive artifacts found",
        formatArtifactList(trackedArtifacts)
      );
    } else {
      report.pass("no tracked sensitive artifacts found");
    }
    warnAboutImages(trackedFiles, report);
  }

  const untrackedResult = runGit(["ls-files", "--others", "--exclude-standard", "-z"], cwd);
  if (untrackedResult.status !== 0) {
    report.fail("untracked files could not be inspected");
  } else {
    const untrackedFiles = splitNullOutput(untrackedResult.stdout ?? "");
    const untrackedArtifacts = untrackedFiles
      .map((path) => ({ path, reason: classifySensitiveArtifact(path) }))
      .filter((artifact) => artifact.reason);
    if (untrackedArtifacts.length) {
      report.warn(
        "untracked sensitive artifacts found",
        formatArtifactList(untrackedArtifacts),
        true
      );
    } else {
      report.pass("no untracked sensitive artifacts found");
    }
    warnAboutImages(untrackedFiles, report);
  }

  if (options.tag) {
    checkReleaseTag(cwd, options.version, report);
  }

  return true;
}

function checkReleaseTag(cwd, version, report) {
  if (!version) {
    report.fail("release tag cannot be checked without a valid version");
    return;
  }
  const expectedTag = releaseTagForVersion(version);
  const tagResult = runGit(
    ["rev-parse", "--verify", `refs/tags/${expectedTag}^{commit}`],
    cwd
  );
  if (tagResult.status !== 0) {
    report.pass(`release tag ${expectedTag} is available`);
    return;
  }

  const headResult = runGit(["rev-parse", "HEAD"], cwd);
  if (headResult.status !== 0) {
    report.fail(`release tag ${expectedTag} could not be checked`);
  } else if (
    (tagResult.stdout ?? "").trim() === (headResult.stdout ?? "").trim()
  ) {
    report.pass(`release tag ${expectedTag} points to HEAD`);
  } else {
    report.fail(`release tag ${expectedTag} does not point to HEAD`);
  }
}

function checkGitignore(cwd, hasGitRepository, report) {
  const gitignorePath = resolve(cwd, ".gitignore");
  if (!existsSync(gitignorePath)) {
    report.warn(".gitignore is missing", [], true);
    return;
  }

  const missingRules = findMissingGitignoreRules(readFileSync(gitignorePath, "utf8"));
  if (missingRules.length) {
    report.warn(
      ".gitignore is missing required safety rules",
      missingRules.map((rule) => `  - ${rule}`),
      true
    );
  } else {
    report.pass(".gitignore contains required safety rules");
  }

  if (!hasGitRepository) return;

  const ignoredCriticalPaths = CRITICAL_PROJECT_PATHS.filter((path) => existsSync(resolve(cwd, path)))
    .filter((path) => runGit(["check-ignore", "--no-index", "-q", "--", path], cwd).status === 0);

  if (ignoredCriticalPaths.length) {
    report.warn(
      "critical project files are ignored",
      ignoredCriticalPaths.map((path) => `  - ${path}`),
      true
    );
  } else {
    report.pass("critical project files are not ignored");
  }
}

function checkDockerignore(cwd, report) {
  const dockerignorePath = resolve(cwd, ".dockerignore");
  if (!existsSync(dockerignorePath)) {
    report.warn(".dockerignore is missing", [], true);
    return;
  }

  const missingRules = findMissingDockerignoreRules(readFileSync(dockerignorePath, "utf8"));
  if (missingRules.length) {
    report.warn(
      ".dockerignore is missing required safety rules",
      missingRules.map((rule) => `  - ${rule}`),
      true
    );
  } else {
    report.pass(".dockerignore contains required safety rules");
  }
}

function runOptionalChecks(cwd, packageJson, options, report) {
  const requested = [
    ["build", options.build],
    ["lint", options.lint],
    ["test", options.test]
  ];

  for (const [scriptName, enabled] of requested) {
    if (!enabled) continue;
    if (!packageJson.scripts?.[scriptName]) {
      report.warn(`${scriptName} script is not defined; check skipped`);
      continue;
    }
    const result = runNpmScript(scriptName, cwd);
    if (result.status === 0) {
      report.pass(`${scriptName} passed`);
    } else {
      report.fail(`${scriptName} failed`);
    }
  }
}

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  const options = parseArguments(argv);
  const report = createReport(options.strict);

  if (options.unknown.length) {
    report.fail(
      "unknown command-line flags",
      options.unknown.map((argument) => `  - ${argument}`)
    );
  }

  let packageJson;
  try {
    packageJson = JSON.parse(readFileSync(resolve(cwd, "package.json"), "utf8"));
  } catch {
    report.fail("package.json could not be read");
    report.print();
    return 1;
  }

  options.version = checkPackageVersion(packageJson, report);
  checkReleaseMetadata(cwd, packageJson, options.version, report);
  checkDeploymentExamples(cwd, options.version, report);
  checkHelmDeployment(cwd, packageJson, options.version, report);
  const hasGitRepository = checkGitRepository(cwd, options, report);
  checkGitignore(cwd, hasGitRepository, report);
  checkDockerignore(cwd, report);

  if (!report.hasFailures()) {
    runOptionalChecks(cwd, packageJson, options, report);
  } else if (options.build || options.lint || options.test) {
    report.warn("build, lint, and test checks skipped because safety checks failed");
  }

  report.print();
  return report.hasFailures() ? 1 : 0;
}

const isMainModule =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  process.exitCode = main();
}
