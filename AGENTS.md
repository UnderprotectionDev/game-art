# GameArtCraft

## Before changes

1. **Implementation report: `$implement` or `$implement-spec` only.** `implementation.md` is produced only when the user starts the task with one of these two commands. For those tasks, read the [implementation report contract](docs/specs/IMPLEMENTATION-REPORT.md) and record the starting SHA before the first change.
2. **Feature scope.** Use [local specs and tickets](docs/specs/) as the issue tracker. Read the relevant `spec.md`, `tickets/*.md` and linked phase context under `docs/workflow/`. Honor `Blocked by` dependencies and work within the ticket's acceptance criteria.
3. **Product decisions.** Apply [approved decisions](docs/prd/decisions.md) and [scope exclusions](docs/prd/out-of-scope.md). Resolve [open decisions](docs/prd/open-decisions.md) through their designated tickets. Before MVP product implementation, real AI integration or distribution, check what the [AI usage-permission gate](docs/references/ai-access-validation.md#kullanım-izni) authorizes.
4. **Tech Stack.** Before implementation, refactors or dependency changes, map every affected responsibility to its [Tech Stack](docs/tech-stack.md) decision. Use the primary choice and documented version. Follow the [bootstrap inventory](docs/tech-stack.md#başlangıç-kurulum-envanteri) and add other dependencies only when needed. Use conditional alternatives only when evidence shows their trigger applies. If the stack cannot meet a spec requirement, record the new choice, responsibility and rationale in Tech Stack before introducing it.

## Implementation boundaries

- **Structure.** Use the [target tree](structure.md) for module boundaries, file placement and test layout. Create entries as the work needs them. Use the [Glossary](GLOSSARY.md) for canonical English terms in code and docs.
- **Desktop ownership.** Keep product behavior in the Rust core and the core independent of Electron and Node. Keep native bindings thin and transport contracts in `packages/contracts`. Follow the [process boundaries and diagnostics rules](docs/tech-stack.md#masaüstü-backend-ve-süreçler-arası-iletişim) for main, preload, worker and renderer. Preserve renderer isolation. Log operational metadata and correlation IDs. Keep secrets out of all logs, and raw prompts and images out of default logs.
- **UI and state.** Find the ticket's surfaces and shared components in the [design map](docs/design/README.md). Implement approved behavior and use the agreed UI language. Keep product composition feature-local and shared primitives feature-independent. Follow [Store, form and canvas ownership](docs/tech-stack.md#editör-durum-ve-görüntü-işleme). Use the owner's public API. Before adding state or custom logic, name the requirement existing APIs and derived values cannot cover.
- **UI SDK.** Before use, read the [project boundary](docs/tech-stack.md#editör-durum-ve-görüntü-işleme) and the installed version's `apps/desktop/node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and `apps/desktop/node_modules/@ui-sdk/react/docs/llms.txt`. For custom primitives, consult the relevant headings in `core.md` and read `rendering.md` in the React docs directory. Project ownership and scope rules take precedence over upstream skill guidance.
- **Persistence and jobs.** Apply the [local data and recovery decisions](docs/tech-stack.md#yerel-veri-ve-arka-plan-işleri) for project files, catalog rebuilds, job journal, single-writer ownership and retries. Preserve immutable Sources and approved Revisions. Keep local operations usable offline.

## Verification and handoff

1. **Standards.** During implementation and Standards review, trace every changed responsibility from its Tech Stack decision through the actual code path. Verify that the owner handles reads, writes and side effects, and that added state or custom logic addresses the identified gap. Fix deviations during implementation. In review, cite the code and applicable decision for each mismatch, and the trigger and evidence for each conditional alternative.
2. **Acceptance.** Check every applicable ticket criterion using the spec's test seams, including packaged Electron when required. Run `bun run verify` and applicable [verification checks](docs/tech-stack.md#doğrulama-kapsamı). Run available checks when a planned command is missing. Report missing, failed and unverified checks.
   - **Electron GUI.** Use background test mode for automated and direct launches so windows stay hidden and non-activating. Use foreground windows only at the user's explicit request.
3. **Code review (`$code-review`).** Use the skill's Standards and Spec findings format for standalone and implementation reviews.
4. **Ticket status.** Check off only criteria verified against the delivery. Leave unresolved criteria open and record their status.
5. **Report delivery: `$implement` or `$implement-spec` only.** After verification, review and fixes, deliver the temporary `implementation.md` outside the repo per the report contract.
