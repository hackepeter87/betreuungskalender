# Codex agent collaboration

This repository uses project-scoped Codex configuration to delegate bounded
work while keeping planning, integration, and acceptance with the main agent.
The configuration does not grant release, deployment, merge, or external-write
permissions.

## Requirements and activation

The configuration targets `codex-cli 0.175.0`. The client must
support trusted project configuration in `.codex/config.toml`, custom agents in
`.codex/agents/*.toml`, explicit model selection, and per-agent reasoning
effort. Codex loads project settings only for trusted repositories. After
checking out a configuration change, start a new Codex chat in the repository
to load the updated named roles. Existing chats can retain the old assignments.

`.codex/config.toml` sets the project main default; it does not change personal
or global settings. In the desktop app, open the model and reasoning control
below the composer (open **Advanced** if it shows the Power slider). Select
**GPT-6.2 Sol** and **Medium** before sending the next message. This changes
the next turn's selection, not the named roles loaded for the chat.

## Roles and models

| Role | Configured model | Reasoning | Use |
| --- | --- | --- | --- |
| Main agent | `gpt-6.2-sol` | `medium` | Planning, decisions, integration, and final acceptance; use `high` for difficult debugging or architecture |
| `explorer` | `gpt-6-luna` | `low` | Read-only, targeted repository reconnaissance with cited findings |
| `mechanic` | `gpt-6-luna` | `medium` | Confirmed changes with explicit file ownership and verifiable acceptance criteria |
| `reviewer` | `gpt-6.2-sol` | `high` | Independent review when correctness or regression risk justifies it |
| Unspecified subagent | `gpt-6-luna` | `medium` | Economical default instead of inheriting the main model |

Select `gpt-6.1-terra` explicitly for browser operation, screenshots, and
visual UI checks with a client that exposes those tools. It is not a generic
reviewer or automatic fallback. Use `gpt-6.1-sol` when `gpt-6.2-sol` is
unavailable. Reserve `gpt-6.3-astra` for particularly difficult unresolved
cases. These selections are manual, not automatic model switches.

Agent files can disable unnecessary tools and instructions, but they cannot
override the parent session's sandbox or approval policy. The explorer's
read-only behavior is therefore both an explicit role contract and subject to
main-agent review.

## Delegation contract

The main agent delegates when a sufficiently large task has a clear boundary,
expected output, and verifiable checks. Related routine changes are bundled.
Fully specified transformations use repository tools, formatters, codemods, or
scripts instead of a model where practical.

Every delegated request includes only the necessary files, binding rules,
expected result, and checks. Writing agents receive non-overlapping ownership;
dependent or overlapping changes run sequentially. At most three subagents run
alongside the main agent. Reports remain short and cover evidence or changed
files, checks, and unresolved problems. Only the main agent delegates. Each
custom child profile explicitly forbids spawning further agents. The validated
client does not expose a supported per-role multi-agent capability switch. The
project sets `agents.max_depth = 1` as an additional guard when the client
selects the V1 backend. Codex 0.171.0 can select V2 from model metadata despite
local feature preferences, and V2 ignores that depth limit. Nested delegation
therefore cannot be disabled technically for every configured model in this
client version. The explicit child instruction and main-agent review are the
binding controls in that case.

When Luna fails a clear task due to model error, the main agent takes over
with Sol. Unclear requirements, missing permissions, and broken tests need
diagnosis first, not a model change. A targeted retry can make sense after
the cause is addressed. After two failed attempts on the same problem, the
main agent reassesses or takes over. The main agent reviews delegated output,
integrates it, and runs the required checks.

## Verification

Use the installed client rather than model names from documentation alone:

```bash
codex --version
codex debug models
codex -C /path/to/betreuungskalender --strict-config doctor --summary
```

Check the configuration result in `doctor` separately from unrelated checks
of user state or connectivity. The active desktop session's model catalog can
also differ from the installed CLI's catalog.

`scripts/agent-configuration.test.ts` provides the deterministic repository
gate. It checks the concurrency default, explicit role models and reasoning,
the V1-only depth guard, exact role identifiers, supported disabled child
capabilities, the documented V2 limitation, and the explicit instruction
against nested delegation. Client schema acceptance and account-specific model
availability remain runtime checks because CI does not install or authenticate
Codex.

The agent files establish the **configured** model assignment. Runtime
confirmation requires a newly started session that invokes the named agent and
exposes the child thread's model in its runtime or session metadata. The
Subagents view (or `/subagents`, where available) can be used to inspect the
child thread. Record configured and runtime-confirmed assignments separately;
never infer runtime use solely from a role name.

On 2026-12-15, the active session advertised all models and reasoning levels
listed here. A bounded read-only child using an explicit override completed
with `gpt-6-luna` and `low` recorded in its turn metadata. That verifies the
override, not automatic profile selection. Check the named roles in a new
trusted chat by invoking each without a model override and inspecting the
child's effective model and effort. Verify the main default separately in a
new chat without an explicit model selection override.

If a configured model disappears from the local catalog, do not let the role
fall back silently. Select and document an available replacement appropriate to
the role, including whether its cost class is higher, then validate it in a new
session.

Assess economy across the complete workflow: delegation setup, child runtime,
main-agent review, retries, and integration. Do not invent token counts, prices,
or savings when the client does not expose them.

References:

- [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)
- [Codex configuration basics](https://learn.chatgpt.com/docs/config-file/config-basic)
- [Codex configuration reference](https://learn.chatgpt.com/docs/config-file/config-reference)
- [Desktop model and reasoning selection](https://learn.chatgpt.com/docs/models?surface=app)

