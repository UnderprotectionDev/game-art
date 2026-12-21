# 01 — Approve Walk Clips by Direction

**What to build:** Aynı kamera açısından sekiz klip değerlendirilir; yanlış yandan gelen kuzeybatı adayı reddedildiğinde yalnız o yön için yeniden üretim istenir.

**Blocked by:**

- [31.01 Character Card](../../31-character-card/tickets/01-character-card.md) — aynı karakterin sekiz yönünü birlikte incelemek için kullanılan kart.
- [32.01 Four- and Eight-Direction Character Views](../../32-direction-views/tickets/01-four-and-eight-direction-character-views.md) — kamera açısı ile yönü ayrılmış karakter görünümleri.
- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [ ] Reddedilen tek yön yeniden üretilirken diğer onaylı yönler korunur.
- [ ] Karakter kartında aynı kamera açısından sekiz yön birlikte incelenir; yandan görünen kuzeybatı yürüyüşü reddedilip yalnız o yön yeniden istenir.
- [ ] Manuel kanıt: Kuzeybatı yürüyüşü yenilenirken kamera açısı ve kılıcın tutulduğu el ayrıca incelenir.
- [ ] Sekiz yönlü örnekte reddedilen yönün dışında diğer onaylı kareler birebir korunur.
- [ ] Aynı onaylı malzeme seçimi ve yerel seed ile yönler/kareler arasında tutarlı palet eşleme yapılabilir; kaynak alfa, maske dışı pikseller ve geometri korunur. Bu AI seed değildir.

[Phase Specification](../spec.md)
