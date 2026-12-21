# 01 — Godot 4 Animation Delivery

**What to build:** PNG, atlas ve SpriteFrames ile walk klibi Godot 4’te elle kurulmadan oynar; gizli kareler dışarıda kalır, yürüyüş karelerinin göreli süreleri ve ayak hizası önizlemeyle eşleşir. 25.01 hedef uyumluluk matrisi esas alınır; gerçek SpriteFrames import sonucu kaydedilir.

**Blocked by:**

- [24.01 Sprite Sheet Creation](../../24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.
- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [25.01 Deliver to a Fixed Location in the Godot Project](../../25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) — Godot proje köküne sabit teslim.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

- [ ] Godot 4'te walk klibi SpriteFrames ve atlasla elle tekrar kurmadan oynar.
- [ ] Gizli kare yoktur, basış süresi komşunun iki katıdır ve ayak çizgisi uygulamayla eşleşir.
- [ ] Kırpılmış karelerin kenar payı gerçek import ile denenir.
- [ ] Atlas ve SpriteFrames aynı walk klibinin karelerini, sürelerini ve ayak hizasını taşır. 25.01 hedef uyumluluk matrisi esas alınır; gerçek SpriteFrames import sürümü ve sonucu kaydedilir, destek aralığı bu ticket’ta yeniden seçilmez.
- [ ] Godot’ta gerçek SpriteFrames kaydedilip yeniden açılır; tek 64×64 walk klibinin kare sırası, süreleri, gizlenen kare ve ayak hizası doğru oynar. Sekiz yön 33.02’de sınanır.

[Phase Specification](../spec.md)
