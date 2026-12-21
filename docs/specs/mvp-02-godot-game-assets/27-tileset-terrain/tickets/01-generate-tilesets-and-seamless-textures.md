# 01 — Generate Tilesets and Seamless Textures

**What to build:** Platformer örneği gibi seçilen çevre için tekrar kullanılabilir tile parçaları oluşturulur. Yerel işleme fizibilitesi örnek görüntüyle sınanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [27.03 Evaluate Tileset and Terrain Transition Algorithms](03-evaluate-tileset-and-terrain-transition-algorithms.md) — seçilen tileset işleme yöntemi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

**Scope condition:** [27.03 kararı](03-evaluate-tileset-and-terrain-transition-algorithms.md) hangi adımların yerel algoritmayla, hangilerinin AI üretimiyle yapılacağını belirler; yerel adımlar çevrimdışı çalışır.

- [ ] Tekrar kullanılabilir tile parçaları ve seamless doku üretilir.
- [ ] Platformer örneğinden oluşturulan tile parçaları sonuçta tek tek incelenebilir.

[Phase Specification](../spec.md)
