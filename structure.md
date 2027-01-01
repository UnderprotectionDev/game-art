# structure.md

```text
.
├── .agents/
│   └── skills/
├── .claude/
│   └── skills/
├── .github/
│   ├── dependabot.yml
│   └── workflows/
│       ├── ci.yml
│       ├── codeql.yml
│       ├── dependency-audit.yml
│       ├── fallow.yml
│       ├── performance.yml
│       ├── react-doctor.yml
│       ├── release.yml
│       └── web-release.yml
├── apps/
│   ├── desktop/
│   │   ├── src/
│   │   │   ├── main/
│   │   │   │   ├── ipc/
│   │   │   │   ├── state/
│   │   │   │   └── workers/
│   │   │   ├── preload/
│   │   │   ├── renderer/
│   │   │   │   ├── assets/
│   │   │   │   ├── features/
│   │   │   │   │   ├── _states/
│   │   │   │   │   │   ├── images/
│   │   │   │   │   │   │   ├── clip/
│   │   │   │   │   │   │   ├── references/
│   │   │   │   │   │   │   ├── tilesets/
│   │   │   │   │   │   │   └── vfx/
│   │   │   │   │   │   └── scenes/
│   │   │   │   │   ├── _variants/
│   │   │   │   │   │   ├── editor-dock/
│   │   │   │   │   │   └── library-inspector/
│   │   │   │   │   ├── ai-connection/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── animations/
│   │   │   │   │   │   ├── canvas/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── reskin-review/
│   │   │   │   │   │       ├── clip-editor/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       └── sprite-sheet/
│   │   │   │   │   ├── asset-tasks/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── assistant/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── candidates/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── characters/
│   │   │   │   │   │   ├── assets/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── clips/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       ├── direction-review/
│   │   │   │   │   │       ├── palette/
│   │   │   │   │   │       ├── stage/
│   │   │   │   │   │       └── views/
│   │   │   │   │   ├── design-documents/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── editor/
│   │   │   │   │   │   ├── canvas/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── workspace/
│   │   │   │   │   ├── exports/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       ├── forms/
│   │   │   │   │   │       └── godot/
│   │   │   │   │   ├── fonts/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── generation/
│   │   │   │   │   │   ├── presets/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── reskin/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       └── forms/
│   │   │   │   │   ├── image-viewer/
│   │   │   │   │   │   ├── canvas/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   ├── jobs/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── workspace/
│   │   │   │   │   ├── library/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── parallax/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── project-canvas/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── project-memory/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       └── forms/
│   │   │   │   │   ├── projects/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       └── forms/
│   │   │   │   │   ├── recipes/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       └── forms/
│   │   │   │   │   ├── references/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       └── components/
│   │   │   │   │   ├── styles/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       └── forms/
│   │   │   │   │   ├── tilesets/
│   │   │   │   │   │   ├── assets/
│   │   │   │   │   │   ├── canvas/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── components/
│   │   │   │   │   │       ├── forms/
│   │   │   │   │   │       └── terrain/
│   │   │   │   │   ├── ui-kits/
│   │   │   │   │   │   ├── canvas/
│   │   │   │   │   │   ├── store/
│   │   │   │   │   │   └── ui/
│   │   │   │   │   │       ├── nine-slice/
│   │   │   │   │   │       └── components/
│   │   │   │   │   └── vfx/
│   │   │   │   │       ├── assets/
│   │   │   │   │       ├── store/
│   │   │   │   │       └── ui/
│   │   │   │   │           ├── editor/
│   │   │   │   │           ├── generate/
│   │   │   │   │           └── review/
│   │   │   │   ├── shared/
│   │   │   │   ├── ipc/
│   │   │   │   ├── index.html
│   │   │   │   └── main.tsx
│   │   │   └── worker/
│   │   │       ├── ipc/
│   │   │       └── native/
│   │   ├── tests/
│   │   ├── electron-builder.yml
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── electron.vite.config.ts
│   └── web/
│       ├── src/
│       │   ├── features/
│       │   │   ├── downloads/
│       │   │   │   └── ui/
│       │   │   │       └── views/
│       │   │   ├── product/
│       │   │   │   └── ui/
│       │   │   │       └── views/
│       │   │   └── release-notes/
│       │   │       └── ui/
│       │   │           └── views/
│       │   ├── routes/
│       │   │   ├── __root.tsx
│       │   │   ├── downloads.tsx
│       │   │   ├── index.tsx
│       │   │   └── release-notes.tsx
│       │   ├── router.tsx
│       │   └── routeTree.gen.ts
│       ├── tests/
│       ├── package.json
│       ├── playwright.config.ts
│       ├── tsconfig.json
│       ├── vite.config.ts
│       └── vite.preview.config.ts
├── crates/
│   ├── cli/
│   │   ├── src/
│   │   │   └── main.rs
│   │   └── Cargo.toml
│   ├── core/
│   │   ├── examples/
│   │   ├── src/
│   │   │   ├── action_id.rs
│   │   │   ├── animations/
│   │   │   │   └── clip_editor/
│   │   │   ├── asset_tasks/
│   │   │   ├── assets/
│   │   │   ├── assistant/
│   │   │   ├── characters/
│   │   │   ├── design_documents/
│   │   │   ├── diagnostics.rs
│   │   │   ├── editing/
│   │   │   ├── exports/
│   │   │   │   ├── godot_clip/
│   │   │   │   ├── godot_clip_set/
│   │   │   │   ├── godot_files/
│   │   │   │   ├── godot_tileset/
│   │   │   │   └── godot_ui_kit/
│   │   │   ├── fonts/
│   │   │   ├── generation/
│   │   │   │   ├── presets/
│   │   │   │   └── providers/
│   │   │   │       └── codex/
│   │   │   │           └── generation/
│   │   │   ├── jobs/
│   │   │   ├── library/
│   │   │   ├── parallax/
│   │   │   ├── project_canvas/
│   │   │   ├── project_memory/
│   │   │   ├── projects/
│   │   │   ├── recipes/
│   │   │   ├── references/
│   │   │   ├── storage/
│   │   │   │   ├── catalog/
│   │   │   │   │   └── migrations/
│   │   │   │   ├── job_journal/
│   │   │   │   │   └── migrations/
│   │   │   │   └── project_files/
│   │   │   │       ├── records/
│   │   │   │       └── migrations/
│   │   │   ├── styles/
│   │   │   ├── tilesets/
│   │   │   ├── ui_kits/
│   │   │   │   └── nine_slice/
│   │   │   ├── vfx/
│   │   │   └── lib.rs
│   │   ├── tests/
│   │   │   └── fixtures/
│   │   └── Cargo.toml
│   └── node/
│       ├── src/
│       │   ├── project_lock_tests.rs
│       │   └── lib.rs
│       ├── build.rs
│       ├── Cargo.toml
│       └── package.json
├── docs/
│   ├── design/
│   │   ├── assets/
│   │   ├── pages/
│   │   ├── research/
│   │   └── README.md
│   ├── prd/
│   │   ├── mvp-01-single-image-production.md
│   │   ├── mvp-02-godot-game-assets.md
│   │   ├── mvp-03-art-production-and-editing.md
│   │   ├── mvp-04-project-memory-and-library.md
│   │   ├── mvp-05-automation-and-delivery.md
│   │   ├── decisions.md
│   │   ├── open-decisions.md
│   │   ├── out-of-scope.md
│   │   └── vision.md
│   ├── references/
│   │   ├── landing/
│   │   ├── landing-review/
│   │   ├── ai-access-validation.md
│   │   ├── bootstrap-validation.md
│   │   ├── feature-catalog.md
│   │   ├── landing-components.md
│   │   ├── landing-inspiration.md
│   │   ├── README.md
│   │   └── research.md
│   ├── specs/
│   │   ├── mvp-01-single-image-production/
│   │   ├── mvp-02-godot-game-assets/
│   │   ├── mvp-03-art-production-and-editing/
│   │   ├── mvp-04-project-memory-and-library/
│   │   └── mvp-05-automation-and-delivery/
│   └── tech-stack.md
├── packages/
│   ├── contracts/
│   │   ├── src/
│   │   │   ├── system/
│   │   │   ├── ai-connection/
│   │   │   ├── animations/
│   │   │   ├── asset-tasks/
│   │   │   ├── assets/
│   │   │   ├── assistant/
│   │   │   ├── characters/
│   │   │   ├── design-documents/
│   │   │   ├── editing/
│   │   │   ├── errors/
│   │   │   ├── exports/
│   │   │   ├── fonts/
│   │   │   ├── generation/
│   │   │   │   └── presets/
│   │   │   ├── jobs/
│   │   │   ├── library/
│   │   │   ├── parallax/
│   │   │   ├── project-canvas/
│   │   │   ├── project-memory/
│   │   │   ├── projects/
│   │   │   ├── recipes/
│   │   │   ├── references/
│   │   │   ├── styles/
│   │   │   ├── tilesets/
│   │   │   ├── ui-kits/
│   │   │   └── vfx/
│   │   ├── tests/
│   │   └── package.json
│   └── ui/
│       ├── .storybook/
│       ├── components.json
│       ├── src/
│       │   ├── components/
│       │   └── styles/
│       ├── tests/
│       ├── package.json
│       ├── tsconfig.json
│       └── vitest.config.ts
├── patches/
│   ├── @electron-asar@3.4.1.patch
│   ├── node-gyp@12.4.0.patch
│   ├── rimraf@2.6.3.patch
│   └── rimraf@3.0.2.patch
├── scripts/
│   ├── check-macos.sh
│   ├── check-report.ts
│   ├── check-report.test.ts
│   ├── ci-pass.test.ts
│   ├── desktop-affected.ts
│   ├── desktop-affected.test.ts
│   └── packaging-dependencies.test.ts
├── .editorconfig
├── .gitattributes
├── .gitignore
├── .node-version
├── .husky/
├── AGENTS.md
├── CLAUDE.md
├── bun.lock
├── bunfig.toml
├── Cargo.lock
├── Cargo.toml
├── deny.toml
├── GLOSSARY.md
├── package.json
├── README.md
├── rust-toolchain.toml
├── knip.json
├── oxlint.config.mjs
├── oxfmt.config.mjs
├── playwright.config.ts
├── tsconfig.base.json
├── tsconfig.json
├── vitest.config.ts
└── structure.md
```
