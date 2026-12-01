# 02 — Build a Motion Pack

**What to build:** Karakterin klipleri adlandırılmış ortak hücreli pakete alınır; yürüyüş ve saldırı ayrı hareketler olarak sürelerini korur.

**Blocked by:**

- [47.01 Align Character Scale and Feet Across Clips](01-align-character-scale-and-feet-across-clips.md) — ölçeği ve ayak hizası düzeltilmiş klipler.
- [26.01 Godot 4 Animation Delivery](../../26-godot-clip/tickets/01-godot-4-animation-delivery.md) — Godot’ta oynatılabilen atlas ve SpriteFrames.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Klipler ortak hücre ölçüsüyle karaktere bağlı pakette toplanır.
- [ ] Yürüyüş ile saldırı art arda oynatılır; kasıtlı eğilme/sıçrama korunurken ölçek ve ayak hizası düzeltilir, ortak hücreli adlandırılmış paket hazırlanır.
- [ ] İki klip Godot 4’e teslim edilir. Yürüyüşten saldırıya geçildiğinde gövde boyu ve yere basan ayağın konumu uygulamadaki önizlemeyle eşleşir.

[Phase Specification](../spec.md)
