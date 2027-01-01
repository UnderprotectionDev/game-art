# Feature map

The map covers desktop specs 03–39. Spec 33 has separate entries for clips and colours. Each row links to a feature file for a spec in `docs/specs/mvp-01-single-image-production/` or `docs/specs/mvp-02-godot-game-assets/`. Each says what the feature is from the user's side, how to reach it, how a journey drives it, and what proves it works. A proof of a change covers every entry point its file lists, not only the convenient one.

| Spec area | Feature file | Journey |
| --- | --- | --- |
| 03 Codex connection | [03-codex-connection.md](03-codex-connection.md) | `journeys/connection.verify.ts`, `journeys/worker-recovery.verify.ts` |
| 04 Projects | [04-projects.md](04-projects.md) | `journeys/projects.verify.ts`, `journeys/everyday-use.verify.ts`, `journeys/large-project.verify.ts`, `journeys/damaged-records.verify.ts` |
| 05 Generation jobs | [05-generation-jobs.md](05-generation-jobs.md) | `journeys/generation.verify.ts`, `journeys/job-journal.verify.ts`, `journeys/unsent-slots.verify.ts`, `journeys/library-care.verify.ts`, `journeys/usage-limit-accounts.verify.ts` |
| 06 Generation | [06-generation.md](06-generation.md) | `journeys/generation.verify.ts`, `journeys/library-care.verify.ts` |
| 07 PNG import | [07-png-import.md](07-png-import.md) | `journeys/import.verify.ts`, `journeys/library-care.verify.ts` |
| 08 Palette lock | [08-palette-lock.md](08-palette-lock.md) | `journeys/art-direction.verify.ts` |
| 09 Style profile | [09-style-profile.md](09-style-profile.md) | `journeys/art-direction.verify.ts` |
| 10 Pixel grid and scaling | [10-pixel-grid-scaling.md](10-pixel-grid-scaling.md) | `journeys/grid-and-real-size.verify.ts` |
| 11 Real-size view | [11-real-size-view.md](11-real-size-view.md) | `journeys/grid-and-real-size.verify.ts`, `journeys/preview-scale.verify.ts` |
| 12 Target-size candidate review | [12-target-size-candidate-review.md](12-target-size-candidate-review.md) | `journeys/candidate-review.verify.ts` |
| 13 Candidate approval | [13-candidate-approval.md](13-candidate-approval.md) | `journeys/approval.verify.ts`, `journeys/keep-candidates.verify.ts`, `journeys/library-care.verify.ts` |
| 14 Background transparency | [14-background-transparency.md](14-background-transparency.md) | `journeys/transparency-and-cleanup.verify.ts`, `journeys/large-images.verify.ts` |
| 15 Palette colour tools | [15-palette-color-tools.md](15-palette-color-tools.md) | `journeys/color-tools.verify.ts`, `journeys/everyday-use.verify.ts`, `journeys/library-care.verify.ts` |
| 16 Manual cleanup | [16-manual-cleanup.md](16-manual-cleanup.md) | `journeys/transparency-and-cleanup.verify.ts`, `journeys/generation.verify.ts` |
| 17 Library | [17-library.md](17-library.md) | `journeys/library.verify.ts`, `journeys/library-care.verify.ts`, `journeys/damaged-records.verify.ts`, `journeys/viewport-overflow.verify.ts` |
| 18 PNG export | [18-png-export.md](18-png-export.md) | `journeys/png-export.verify.ts` |
| 19 AI prompt edit | [19-ai-prompt-edit.md](19-ai-prompt-edit.md) | `journeys/prompt-edit.verify.ts` |
| 20 HD art | [20-hd-art.md](20-hd-art.md) | `journeys/hd-art.verify.ts`, `journeys/large-images.verify.ts` |
| 21 Offline local work | [21-offline-local-work.md](21-offline-local-work.md) | `journeys/offline.verify.ts`, `journeys/mvp.verify.ts` |
| 22 Animation Clip Generation (MVP 2) | [22-animation-generation.md](22-animation-generation.md) | `journeys/animation-generation.verify.ts` |
| 23 Clip editing (MVP 2) | [23-clip-editing.md](23-clip-editing.md) | `journeys/clip-editing.verify.ts` |
| 24 Sprite sheet (MVP 2) | [24-sprite-sheet.md](24-sprite-sheet.md) | `journeys/sprite-sheet.verify.ts` |
| 25 Godot delivery | [25-godot-delivery.md](25-godot-delivery.md) | `journeys/godot-delivery.verify.ts` |
| 26 Godot clip delivery | [26-godot-clip.md](26-godot-clip.md) | `journeys/godot-clip.verify.ts`, `journeys/direction-delivery.verify.ts` |
| 27 Tilesets | [27-tileset-terrain.md](27-tileset-terrain.md) | `journeys/tilesets.verify.ts`, `audits/tilesets-parity/parity.ts` |
| 28 Terrain transitions | [28-terrain-transitions.md](28-terrain-transitions.md) | `journeys/terrain.verify.ts`, `audits/tilesets-parity/parity.ts` |
| 29 Godot 4 TileSet delivery | [29-godot-tileset.md](29-godot-tileset.md) | `journeys/godot-tileset.verify.ts` |
| 30 Reference Sets | [30-reference-sets.md](30-reference-sets.md) | `journeys/reference-sets.verify.ts` |
| 31 Character Card | [31-character-card.md](31-character-card.md) | `journeys/character-card.verify.ts` |
| 32 Direction views | [32-direction-views.md](32-direction-views.md) | `journeys/direction-views.verify.ts` |
| 33 Direction clips | [33-direction-clips.md](33-direction-clips.md) | `journeys/direction-clips.verify.ts`, `journeys/direction-delivery.verify.ts` |
| 33 Direction colours | [33-direction-colors.md](33-direction-colors.md) | `journeys/direction-colors.verify.ts` |
| 34 Animation reskin | [34-animation-reskin.md](34-animation-reskin.md) | `journeys/animation-reskin.verify.ts`, `journeys/direction-delivery.verify.ts` |
| 35 UI kits and state images | [35-ui-kit.md](35-ui-kit.md) | `journeys/ui-kit.verify.ts` |
| 36 Nine-slice | [36-nine-slice.md](36-nine-slice.md) | `journeys/nine-slice.verify.ts` |
| 37 Asset manifest | [37-asset-manifest.md](37-asset-manifest.md) | `journeys/asset-manifest.verify.ts` |
| 38 Godot UI Theme | [38-godot-theme.md](38-godot-theme.md) | `journeys/godot-theme.verify.ts` |
| 39 Effects | [39-vfx.md](39-vfx.md) | `journeys/vfx-generate.verify.ts`, `journeys/vfx.verify.ts` |
| MVP 2 acceptance | [39-vfx.md](39-vfx.md#mvp-2-acceptance) | `journeys/mvp2.verify.ts` |

Journeys that generate images in either MVP use the fake Codex app-server (`launchApp({ codex: "fake" })`). Offline journeys can reopen the saved project without a provider. Real-provider acceptance stays with the spec's own tickets.
