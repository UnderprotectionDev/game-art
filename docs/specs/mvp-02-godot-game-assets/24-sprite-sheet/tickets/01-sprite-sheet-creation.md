# 01 — Sprite Sheet Creation

**What to build:** Düzenlenmiş klibin görünür kareleri tek bir sprite sheet olarak paketlenir.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.

**Status:** implemented — verified locally on compiled Windows Electron (27 Dec 2026)

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Düzenlenmiş yürüyüşün görünür kareleri sabit hücre düzenine doğru sıralanır.
- [x] Gizli kare paketlenmez, piksel ve pivot hizası korunur.

## Delivery notes

- **Evidence.** `crates/core/tests/clip_editing.rs` (the `a_sprite_sheet_*` tests) decodes the written PNG and compares RGBA. [`sprite-sheet.verify.ts`](../../../../../.claude/skills/verify-gameartcraft/journeys/sprite-sheet.verify.ts) repeats the comparison on the compiled app with a moved, a hidden, a held, a re-pivoted and a raised frame.
- **Where the PNG goes.** `sprite-sheets/<assetId>.<revisionId>/<character>_<clip>.png` in the project folder. Only approved Revisions are packed.
- **Open for 26.** **Continue to Godot…** is on the screen and stays blocked until [26.01](../../26-godot-clip/tickets/01-godot-4-animation-delivery.md) delivers clips.
- **Decided by the product owner (27 Dec 2026).** The **Sprite sheet** action on saved clips stays, and the clip canvas covers nearly clear pixels too. Both are in the [approved decisions](../../../../prd/decisions.md).
- **Not drawn in Paper.** The **Sprite sheet** action on saved clips, the loading and unreadable states, and the `WRITE_FAILED` text.
- **Pivot outside the cell.** A pivot can lie far from the picture. The preview then says how far the ground line is from the cell instead of drawing it off screen.
- **Not checked.** macOS, the packaged build and hosted CI. On Windows 23 Electron tests stop before launch because they need a Unix Codex fixture.

[Phase Specification](../spec.md)
