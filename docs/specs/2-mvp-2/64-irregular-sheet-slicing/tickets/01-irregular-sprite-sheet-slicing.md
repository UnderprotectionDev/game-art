# 01 — Irregular Sprite Sheet Slicing

**What to build:** Düzensiz sheet'te önerilen kesimler düzeltilir; kopuk parçalar konumları korunarak aynı eşyanın şeffaf PNG'sine alınır.

**Blocked by:**

- [07.01 Single PNG Import](../../../1-mvp/07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Önerilen kesimlerde iksir ve kopuk parıltısı tek gruba alınır, bitişik anahtarın sınırı düzeltilir.
- [ ] İki ayrı şeffaf PNG açıldığında parıltı konumu korunur.
- [ ] Kesilen eşyaların saydam kenarları korunur; bitişik eşyalar ayrı dosyalara doğru sınırla ayrılır.
- [ ] Aynı renk temaslı iki ikon ve kopuk parıltı örneğini sına; belirsiz kesim kullanıcı düzeltmesine gider, görünür RGBA yeniden birleştirmede kaybolmaz.
- [ ] Bilinen aynı renkli teması olan iki izole sprite kontrollü birleştirilir ve ownership hatası ölçülür; işaret/elle düzeltme sonrası korunan görünür pikseller birebir yeniden birleşir. Gerçek karışık sheet’te semantik doğruluk bilinmiyorsa kullanıcı onayı olmadan teslim yapılmaz.

[Phase Specification](../spec.md)
