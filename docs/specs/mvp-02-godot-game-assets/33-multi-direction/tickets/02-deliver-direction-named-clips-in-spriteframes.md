# 02 — Deliver Direction-Named Clips in SpriteFrames

**What to build:** Teslim edilen SpriteFrames tek dosyada yön adlarını taşır; kullanıcı bir yönü tekrar teslim ettiğinde diğer yedi klibin kayıtları ve görselleri değişmez.

**Blocked by:**

- [33.01 Approve Walk Clips by Direction](01-approve-walk-clips-by-direction.md) — yön bazında onaylı klipler.
- [26.01 Godot 4 Animation Delivery](../../26-godot-clip/tickets/01-godot-4-animation-delivery.md) — Godot’ta oynatılabilen atlas ve SpriteFrames.
- [25.02 Redeliver to the Same Path](../../25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) — kararlı yola yeniden teslim ve korunmuş sahne bağlantıları.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [ ] Sekiz yön tek SpriteFrames'te `walk_n` … `walk_nw` adlarıyla gelir; yeniden teslim yalnız değişen yönü günceller.
- [ ] Kuzeybatı yürüyüşü yanlış kamera açısıyla geldiğinde yalnız o yön yenilenir. Godot'da aynı SpriteFrames içinde sekiz yön adı korunur; yeniden teslim yalnız walk_nw klibini değiştirir.
- [ ] Gerçek SpriteFrames kaydet/yeniden aç ve 8/8 yön oynatma, atlas hücresi ve süreyi sınar.
- [ ] İkinci klip olarak 64×64 sekiz yönlü zıplama/benzer hava hareketi ile ayrı root offset, 5 oynatma hücresi ve kaynak 3 yeni keypose + tekrar neutral örneği sınanır; bu sayı genel klip sınırı değildir.

[Phase Specification](../spec.md)
