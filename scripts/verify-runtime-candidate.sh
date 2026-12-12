#!/usr/bin/env bash
set -euo pipefail

if [[ "$#" -ne 5 ]]; then
  echo "Usage: $0 <build-tag> <runtime-tag> <expected-node-version> <expected-openssl-version> <platform>" >&2
  exit 64
fi

build_tag="$1"
runtime_tag="$2"
expected_node_version="$3"
expected_openssl_version="$4"
platform="$5"

if [[ ! "$platform" =~ ^[a-z0-9]+/[a-z0-9_-]+(/[a-z0-9_-]+)?$ ]]; then
  echo "Platform must use os/architecture or os/architecture/variant syntax." >&2
  exit 64
fi

for candidate in "$build_tag" "$runtime_tag"; do
  if [[ "$candidate" == *@sha256:* ]]; then
    echo "Candidate must be a tag so the registry state can be refreshed: $candidate" >&2
    exit 64
  fi
done

resolve_digests() {
  local candidate="$1"
  local manifest_json

  if ! manifest_json="$(docker buildx imagetools inspect "$candidate" --format '{{json .Manifest}}')"; then
    echo "Registry inspection failed for $candidate." >&2
    return 1
  fi
  node --input-type=module -e '
    const [manifestJson, requestedPlatform, candidate] = process.argv.slice(1);
    const manifest = JSON.parse(manifestJson);
    const [os, architecture, variant] = requestedPlatform.split("/");
    const matches = (manifest.manifests ?? []).filter((entry) =>
      entry.platform?.os === os &&
      entry.platform?.architecture === architecture &&
      (variant === undefined || entry.platform?.variant === variant)
    );
    const digestPattern = /^sha256:[0-9a-f]{64}$/u;
    if (!digestPattern.test(manifest.digest) || matches.length !== 1 || !digestPattern.test(matches[0].digest)) {
      throw new Error(`Registry did not return one valid ${requestedPlatform} manifest for ${candidate}`);
    }
    console.log(manifest.digest);
    console.log(matches[0].digest);
  ' "$manifest_json" "$platform" "$candidate"
}

docker pull --platform "$platform" "$build_tag" >/dev/null
docker pull --platform "$platform" "$runtime_tag" >/dev/null

build_digests="$(resolve_digests "$build_tag")"
runtime_digests="$(resolve_digests "$runtime_tag")"
build_index_digest="${build_digests%%$'\n'*}"
build_platform_digest="${build_digests#*$'\n'}"
runtime_index_digest="${runtime_digests%%$'\n'*}"
runtime_platform_digest="${runtime_digests#*$'\n'}"
build_ref="${build_tag}@${build_platform_digest}"
runtime_ref="${runtime_tag}@${runtime_platform_digest}"

docker pull --platform "$platform" "$build_ref" >/dev/null
docker pull --platform "$platform" "$runtime_ref" >/dev/null

build_node_version="$(docker run --rm --platform "$platform" "$build_ref" node --version)"
if [[ "$build_node_version" != "v${expected_node_version}" ]]; then
  echo "Build image reports $build_node_version; expected v${expected_node_version}." >&2
  exit 1
fi

runtime_evidence="$(
  docker run --rm \
    --platform "$platform" \
    --entrypoint /nodejs/bin/node \
    --env "EXPECTED_NODE_VERSION=${expected_node_version}" \
    --env "EXPECTED_OPENSSL_VERSION=${expected_openssl_version}" \
    "$runtime_ref" \
    --input-type=module \
    -e '
      import { readFile } from "node:fs/promises";

      if (process.versions.node !== process.env.EXPECTED_NODE_VERSION) {
        throw new Error(`Runtime Node.js ${process.versions.node} does not match ${process.env.EXPECTED_NODE_VERSION}`);
      }
      if (process.versions.openssl !== process.env.EXPECTED_OPENSSL_VERSION) {
        throw new Error(`Runtime OpenSSL ${process.versions.openssl} does not match ${process.env.EXPECTED_OPENSSL_VERSION}`);
      }

      const packageVersion = async (name) => {
        const status = await readFile(`/var/lib/dpkg/status.d/${name}`, "utf8");
        const version = /^Version: (.+)$/mu.exec(status)?.[1];
        if (!version) throw new Error(`Missing package version for ${name}`);
        return version;
      };

      console.log(JSON.stringify({
        node: process.versions.node,
        openssl: process.versions.openssl,
        libc6: await packageVersion("libc6"),
        libssl3t64: await packageVersion("libssl3t64")
      }));
    '
)"

printf 'build_candidate=%s\n' "$build_tag"
printf 'platform=%s\n' "$platform"
printf 'build_index_digest=%s\n' "$build_index_digest"
printf 'build_platform_digest=%s\n' "$build_platform_digest"
printf 'build_node=%s\n' "${build_node_version#v}"
printf 'runtime_candidate=%s\n' "$runtime_tag"
printf 'runtime_index_digest=%s\n' "$runtime_index_digest"
printf 'runtime_platform_digest=%s\n' "$runtime_platform_digest"
printf 'runtime_evidence=%s\n' "$runtime_evidence"
