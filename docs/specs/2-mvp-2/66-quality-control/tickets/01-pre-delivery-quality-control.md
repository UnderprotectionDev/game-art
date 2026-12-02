# 01 — Pre-Delivery Quality Control

**What to build:** Teslim öncesi ölçü, format, saydamlık, piksel grid, döngü, eksik asset/durum ve hedef motor uyumu yerel olarak kontrol edilir; AI oturumu gerekmez.

**Blocked by:**

- [18.01 Validate the Exported PNG](../../../1-mvp/18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [35.02 Approve Each State Image Separately](../../35-ui-kit/tickets/02-approve-each-state-image-separately.md) — ayrı ayrı onaylanabilen düğme durumları.
- [26.01 Godot 4 Animation Delivery](../../26-godot-clip/tickets/01-godot-4-animation-delivery.md) — Godot’ta oynatılabilen atlas ve SpriteFrames.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Örnek sprite/klip teslim öncesinde ölçü, şeffaflık, grid, döngü ve hedef teslim açısından denetlenir.
- [ ] Eksik durumlar görünür.
- [ ] İnternet kesikken yerel kontrol aynı çalışır.
- [ ] 64px örnekte exact ölçü, alfa, palet/grid ve loop durumunu denetle; şüpheli kimlik/katman sonucunu otomatik onaylama.

[Phase Specification](../spec.md)
