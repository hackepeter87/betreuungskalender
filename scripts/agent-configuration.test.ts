import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

async function read(relativePath: string): Promise<string> {
  return readFile(path.join(projectRoot, relativePath), "utf8");
}

test("project defaults pin main and economical subagent models with a V1 depth guard", async () => {
  const config = await read(".codex/config.toml");
  const [mainDefaults] = config.split(/^\[/mu, 1);
  assert.match(mainDefaults, /^model = "gpt-6\.2-sol"$/mu);
  assert.match(mainDefaults, /^model_reasoning_effort = "medium"$/mu);
  assert.match(config, /^\[agents\]$/mu);
  assert.match(config, /^enabled = true$/mu);
  assert.match(config, /^max_concurrent_threads_per_session = 3$/mu);
  assert.match(config, /^max_depth = 1$/mu);
  assert.match(config, /^default_subagent_model = "gpt-6-luna"$/mu);
  assert.match(config, /^default_subagent_reasoning_effort = "medium"$/mu);
  assert.doesNotMatch(config, /^multi_agent_v2\s*=/mu, "a local flag cannot pin V1 for every model");
});

test("guidance discloses that V2 does not enforce the depth guard", async () => {
  const [agents, documentation] = await Promise.all([
    read("AGENTS.md"),
    read("docs/agent-collaboration.md")
  ]);

  for (const guidance of [agents, documentation]) {
    assert.match(guidance, /max_depth = 1/iu);
    assert.match(guidance, /V2/iu);
    assert.match(guidance, /ignore/iu);
    assert.match(guidance, /main-agent review/iu);
  }
});

test("named roles pin models and explicitly forbid further delegation", async () => {
  const roles = {
    explorer: { model: "gpt-6-luna", effort: "low" },
    mechanic: { model: "gpt-6-luna", effort: "medium" },
    reviewer: { model: "gpt-6.2-sol", effort: "high" }
  } as const;

  for (const [role, { model, effort }] of Object.entries(roles)) {
    const config = await read(`.codex/agents/${role}.toml`);
    assert.match(config, new RegExp(`^name = "${role}"$`, "mu"), role);
    assert.match(config, new RegExp(`^model = "${model.replaceAll(".", "\\.")}"$`, "mu"), role);
    assert.match(config, new RegExp(`^model_reasoning_effort = "${effort}"$`, "mu"), role);
    assert.match(config, /spawn or delegate to other agents/iu, role);
    for (const capability of [
      "apps",
      "plugins",
      "memories",
      "request_permissions_tool"
    ]) {
      assert.match(config, new RegExp(`^${capability} = false$`, "mu"), `${role}: ${capability}`);
    }
    assert.doesNotMatch(config, /^multi_agent(?:_v2)?\s*=/mu, `${role}: unsupported feature override`);
    assert.match(config, /^include_instructions = false$/mu, role);
    assert.match(config, /^enabled = false$/mu, `${role}: bundled skills`);
  }
});
