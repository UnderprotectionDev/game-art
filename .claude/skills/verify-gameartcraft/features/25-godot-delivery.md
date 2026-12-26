# Godot delivery

Spec: `docs/specs/mvp-02-godot-game-assets/25-godot-delivery/`. Journey: `journeys/godot-delivery.verify.ts`. Redelivery to the same path belongs to ticket 25.02.

## Sub-features

- **Choose Godot project…** opens the native folder dialog once per Project. The choice survives closing and reopening the Project. **Change…** picks another root.
- **Deliver R1 to Godot** writes the approved PNG to `res://gameartcraft/<asset name>.png` without a save dialog, then opens its receipt with a **Godot** row.
- The version line says **tested version** only for Godot versions with a recorded import. Other 4.x projects read **not a tested version**.
- A refused or missing root shows its reason beside **Choose Godot project…** or **Change…**, and **Check again**.
- An Asset that already has a file at its Godot path shows **Already delivered as E-…** and the button is disabled.

## How to get to it (user POV)

Library → **All assets** → select the Asset → Revision article → **Review export** → the **Godot project** section in the **PNG delivery** column.

## Driving it with Playwright (verify-gameartcraft)

- Copy `apps/desktop/tests/fixtures/godot-delivery/` to a scratch folder and answer the dialog with `s.pickPath(<that folder>)`.
- Project outside the Godot root: only `gameartcraft/<name>.png` is new in the Godot project, and the Project has no `.gdignore`.
- Project inside the Godot root: choosing the target creates an empty `.gdignore` in the Project folder.
- Set `GAC_VERIFY_GODOT` to a Godot 4 console binary to run the real headless import after delivery. The journey then checks which PNGs got a `.import` file, including a control PNG next to the Project and a leftover `.gac-export-<uuid>.tmp`. Without it the journey notes that the import was not run.

## Gotchas

- A written receipt proves the PNG, not the import. Godot imports when its editor has focus, or in the background with **Import Resources When Unfocused**.
- The Godot root cannot be the GameArtCraft project folder or lie inside it, and the Project cannot be the `gameartcraft` folder itself.
- The delivery has an ordinary export receipt, so it is also listed in **Export receipts**.
