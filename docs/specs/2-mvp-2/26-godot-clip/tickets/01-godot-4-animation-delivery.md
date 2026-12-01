# 01 — Godot 4 Animation Delivery

**What to build:** PNG, atlas ve SpriteFrames ile walk klibi Godot 4’te elle kurulmadan oynar; gizli kareler dışarıda kalır, yürüyüş karelerinin göreli süreleri ve ayak hizası önizlemeyle eşleşir. Desteklenecek Godot alt sürümü deneyle seçilir.

**Blocked by:**

- [24.01 Sprite Sheet Creation](../../24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.
- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [25.01 Deliver to a Fixed Location in the Godot Project](../../25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) — Godot proje köküne sabit teslim.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

- [ ] Godot 4'te walk klibi SpriteFrames ve atlasla elle tekrar kurmadan oynar.
- [ ] Gizli kare yoktur, basış süresi komşunun iki katıdır ve ayak çizgisi uygulamayla eşleşir.
- [ ] Kırpılmış karelerin kenar payı gerçek import ile denenir.

- [ ] Atlas ve SpriteFrames aynı walk klibinin karelerini, sürelerini ve ayak hizasını taşır. 26.01’de gerçek import deneyiyle desteklenen Godot 4 alt sürümü kaydedilir. Ortak test sürümü Parallax2D teslimi için en az 4.3 olmalıdır.

[Phase Specification](../spec.md)
