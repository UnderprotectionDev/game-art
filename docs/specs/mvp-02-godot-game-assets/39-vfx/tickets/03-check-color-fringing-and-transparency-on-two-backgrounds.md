# 03 — Check Color Fringing and Transparency on Two Backgrounds

**What to build:** Aynı kare iki farklı oyun arka planında görünür; chroma bulaşması yerel olarak azaltılırken halkanın kendi renginin ve dereceli saydamlığının korunması sınanır.

**Blocked by:**

- [39.02 Reuse VFX Components](02-reuse-vfx-components.md) — saklanmış parçalardan hazırlanan efekt.
- [24.01 Sprite Sheet Creation](../../24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.
- [14.02 Adjust the Alpha Threshold from the Preserved Source](../../../mvp-01-single-image-production/14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) — eşik öncesi kaynaktan düzeltilmiş saydamlık.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [ ] Aynı sheet kar ve mağara zemininde renk saçağı olmadan, halkanın içinden zemin seçilerek oynar.
- [ ] Kaydedilmiş parçalardan büyü efekti oluşturulur; chroma rengine yakın dış halka iki arka planda kontrol edilip kenar rengi temizlenir. Tek şeffaf sheet kar ve mağarada halkanın rengini ve kademeli saydamlığı korur.
- [ ] Yarı saydam glow/ring’de kısmi alfa aralığı ve iki farklı zeminde matte renk kalıntısı doğrulanır; temizleme glow’u silmez.

[Phase Specification](../spec.md)
