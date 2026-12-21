# 02 — Flag Atlases with Changed Sources

**What to build:** Çim PNG'si aynı dosya yolunda değiştiğinde katalog yalnız etkilenmiş atlası eski gösterir; kullanıcı yeniden hazırlayıp dikiş kontrolünü başlatır.

**Blocked by:**

- [28.01 Build Connected Terrain Transitions](01-build-connected-terrain-transitions.md) — taban tile’a bağlı geçiş atlasları.
- [27.02 Preview Tile Seams](../../27-tileset-terrain/tickets/02-preview-tile-seams.md) — döşenmiş dikiş önizlemesi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [ ] Aynı yolda değişen tile'dan sonra yalnız bağlı atlas eski görünür ve yeniden hazırlamayı kullanıcı başlatır.
- [ ] Çim–toprak ve taş–kar atlasları hazırlanır; aynı yoldaki çim değiştirilip proje açıldığında yalnız çim–toprak eski görünür. Kullanıcı güncel atlası üretip dikişi önizler.
- [ ] Manuel kanıt: Yeniden hazırlanan platformer geçişinin görsel uyumu ayrıca incelenir ve kaydedilir.

[Phase Specification](../spec.md)
