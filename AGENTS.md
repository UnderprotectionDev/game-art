# GameArtCraft

## Task context

- Feature work: use the local [specs and tickets](docs/specs/) as the issue tracker. Read the phase's `spec.md`, relevant `tickets/*.md` and their linked phase context under `docs/workflow/`. Follow `Blocked by` dependencies and stay within the ticket's acceptance criteria.
- Product scope and phase gates: follow [product decisions](docs/prd/decisions.md), [open decisions](docs/prd/open-decisions.md) and [out-of-scope decisions](docs/prd/out-of-scope.md). Before MVP product implementation, real AI integration or distribution, check the [AI usage-permission gate](docs/references/ai-access-validation.md#kullanım-izni). Resolve open decisions through their designated ticket; technical feasibility alone does not establish permission.
- UI work: use the [design map](docs/design/README.md) to locate the shared components and work surfaces for the ticket. Distinguish approved behavior from design proposals; use the agreed UI language.
- Before implementation, including refactors and dependency changes, map each affected responsibility to its [Tech Stack](docs/tech-stack.md) decision. Use the primary choice and documented versions, following the approved [bootstrap inventory](docs/tech-stack.md#başlangıç-kurulum-envanteri) for upfront installation and adding other dependencies only when needed. Use conditional alternatives only with evidence that their trigger holds. If the stack cannot meet a spec requirement, resolve the choice and document its responsibility and rationale in Tech Stack before introducing it.
- Architecture, module boundaries, file placement and test layout: follow [Structure](structure.md). It is the target tree, not a scaffold to create in advance.
- Domain terminology: use canonical English terms from [Glossary](GLOSSARY.md) in code and documentation; follow the agreed surface language for UI copy.

## Implementation

- Responsibility ownership: keep product behavior in the Rust core, native bindings thin, transport contracts in `packages/contracts`, and Electron main/preload/worker/renderer within their documented process boundaries. Keep the core independent of Electron and Node; preserve renderer isolation.
- State and UI: use the responsible module or library's public API. Before adding state or custom logic, identify what the existing API or derived data cannot provide. Keep UI feature-local and shared primitives feature-independent. Follow the documented Store, form and canvas ownership in [Tech Stack](docs/tech-stack.md#editör-durum-ve-görüntü-işleme).
- UI SDK: before using it, read the [UI SDK usage boundary](docs/tech-stack.md#editör-durum-ve-görüntü-işleme), the version-matched `apps/desktop/node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and `apps/desktop/node_modules/@ui-sdk/react/docs/llms.txt`. For custom primitives, also locate the relevant headings in `core.md` and read `rendering.md` in the React docs directory. Apply project ownership and scope rules before upstream skill guidance.
- Persistence and jobs: follow the [local data and recovery decisions](docs/tech-stack.md#yerel-veri-ve-arka-plan-işleri) for project files, the rebuildable catalog, job journal, single-writer ownership and retries. Preserve immutable Sources and approved Revisions; keep local operations usable offline.
- Diagnostics: log operational metadata and correlation IDs; exclude secrets and raw prompts or images from default logs.

## Verification

- During implementation and Standards review, trace each changed responsibility through its actual code path to the applicable Tech Stack decision. Verify that reads, updates and side effects go through their owner. For added state or custom logic, identify the requirement existing APIs and derived values cannot cover. Fix deviations during implementation; in review cite the code and decision for each mismatch. For conditional alternatives, cite the trigger and evidence.
- Before handoff, check every applicable ticket acceptance criterion and run the established `bun run verify` plus relevant [verification checks](docs/tech-stack.md#doğrulama-kapsamı). Use the spec's test seams, including packaged Electron checks when required. Until a planned command exists, run available relevant checks and report missing, failed or unverified checks explicitly.
- GUI tests and visual checks: keep automated Electron windows hidden and non-activating by default; use the [background test mode](docs/tech-stack.md#doğrulama-kapsamı) for direct launches too. Open foreground windows only when the user explicitly requests them.
- Local ticket resolution: update acceptance checkboxes only for criteria verified against the delivery; keep unresolved criteria open and record the actual status.
- Implementation (`$implement`, `$implement-spec` only): read the [implementation report contract](docs/specs/IMPLEMENTATION-REPORT.md) before changes to capture the starting SHA. After verification, code review and fixes, follow it at handoff and deliver a temporary, repo-external `implementation.md`.
- Code review (`$code-review`): use the skill's own Standards and Spec findings format, including when invoked during implementation. Standalone review produces no implementation report.
