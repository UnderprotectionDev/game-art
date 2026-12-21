# 01 — Godot 4 UI Theme Delivery

**What to build:** Theme dosyasında dilim sınırları, normal ve devre dışı görünümler hazırdır. Beklemede durumu ayrı PNG ve manifest kaydıyla gelir, tek durum yeniden teslim edildiğinde diğer bağlantılar korunur.

**Blocked by:**

- [36.01 Nine-Slice Panel and Title Preview](../../36-nine-slice/tickets/01-nine-slice-panel-and-title-preview.md) — panelin sınanmış dilim sınırları.
- [37.01 Asset Manifest](../../37-asset-manifest/tickets/01-asset-manifest.md) — durumları güncel teslim yollarıyla eşleyen manifest.
- [25.01 Deliver to a Fixed Location in the Godot Project](../../25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) — hedef Godot uyumluluk matrisi; ilgili format kendi gerçek import testinde doğrulanır.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [ ] Godot 4'te aynı panel görseli ile iki başlık ve genişlik denenir.
- [ ] Hazır durum düğmenin normal görünümüne, kullanılamaz durum devre dışı görünümüne bağlıdır.
- [ ] Beklemede görseli aynı res:// yoluna yeniden teslim edilince mevcut üç durum bağlantısı korunur.
- [ ] Manuel kanıt: Theme içindeki 9-slice kenar payları uygulama önizlemesiyle eşleşir.
- [ ] Godot’ta Theme yeniden içe alınır, iki genişlikte köşe ölçüsü ve yalnız değiştirilen durumun dosyası doğrulanır.

[Phase Specification](../spec.md)
