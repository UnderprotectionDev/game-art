# Godot delivery

Spec: `docs/specs/mvp-02-godot-game-assets/25-godot-delivery/`. Journey: `journeys/godot-delivery.verify.ts`.

## Sub-features

- **Choose Godot project…** opens the native folder dialog once per Project. The choice survives closing and reopening the Project. **Change…** picks another root.
- The **Godot connection** status beside Project and Codex shows **Not connected** until a target is ready, then shows `res:// →` followed by its short path. The journey checks the status before choosing, after saving, and after reopening the Project.
- **Deliver R1 to Godot** writes the approved PNG to `res://gameartcraft/<asset name>.png` without a save dialog, then opens its receipt with a **Godot** row.
- The version line says **tested version** only for Godot versions with a recorded import. Other 4.x projects read **not a tested version**.
- A refused or missing root shows its reason beside **Choose Godot project…** or **Change…**, and **Check again**.
- Approving a new Revision writes nothing. **Review export** then shows the **Redelivery** group with **In Godot now** beside the new Revision, and **Redeliver R2 to Godot** replaces the PNG at the same `res://` path. The earlier receipt stays under **Writes to this path**.
- The Revision that is already there shows **Already delivered as E-…** and the button is disabled.
- A file whose bytes are not one of the Asset's deliveries is never replaced. The section says it **was changed outside GameArtCraft** and offers **Check again**.

## How to get to it (user POV)

Library → **All assets** → select the Asset → **Deliver to Godot…** in its inspector (or Revision article → **Review export**) → the **Godot project** section in the **PNG delivery** column.

## Driving it with Playwright (verify-gameartcraft)

- Copy `apps/desktop/tests/fixtures/godot-delivery/` to a scratch folder and answer the dialog with `s.pickPath(<that folder>)`.
- Project outside the Godot root: only `gameartcraft/<name>.png` is new in the Godot project, and the Project has no `.gdignore`.
- Project inside the Godot root: choosing the target creates an empty `.gdignore` in the Project folder.
- Set `GAC_VERIFY_GODOT` to a Godot 4 console binary to run the real headless import after delivery. The journey then checks which PNGs got a `.import` file, including a control PNG next to the Project and a leftover `.gac-export-<uuid>.tmp`. Without it the journey notes that the import was not run.
- Redelivery needs R2: **Edit locally** → **Grid** → 64 → **Apply grid** → **Keep C-…** → **Approve new Revision**.
- Set `GAC_VERIFY_GODOT_SESSION` to the folder of an observer that keeps a real Godot editor open. The redelivery journey reads `ready.json` (`godot_root`), `redeliver.json` and `passed.json` or `failed.json` from it, so the reimport happens in that editor. Without it the journey notes that no live editor was observed.

## Gotchas

- A written receipt proves the PNG, not the import. Godot imports when its editor has focus, or in the background with **Import Resources When Unfocused**.
- Godot 4.8 skips a changed file whose whole-second modification time is the same, so a redelivered PNG always gets a later second and can be dated a moment ahead of the clock.
- Godot 4.8 also lists a folder again only when its whole-second time changes, so each delivery dates `gameartcraft` (and the Godot root when the folder is new) a moment ahead of the clock.
- When the saved target disappears, **Godot Unavailable** and **Change** stay in view above the empty receipt. Reconnect the moved game, deliver the next Revision and compare the PNG and import settings. To test a volume change, put the Playwright output on a different drive from the temporary project.
- A Godot project that was moved and chosen again keeps the `res://` path when the PNG there still holds the bytes of one of the Asset's deliveries.
- The Godot root cannot be the GameArtCraft project folder or lie inside it, and the Project cannot be the `gameartcraft` folder itself.
- The delivery has an ordinary export receipt, so it is also listed in **Export receipts**.
