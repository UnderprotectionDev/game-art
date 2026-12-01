# 01 — Batch Export

**What to build:** Seçilen teslimler tek işlemde toplu dışa aktarılır.

**Blocked by:**

- [18.02 Keep Each Export Bound to Its Source Revision](../../../1-mvp/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.
- [92.01 Filename Templates](../../92-naming-templates/tickets/01-filename-templates.md) — toplu teslimde kullanılacak ad şablonu.
- [88.01 Animation Media Export](../../88-animation-media-export/tickets/01-animation-media-export.md) — toplu seçimdeki GIF çıktısı.
- [89.01 Sprite Atlas and JSON Export](../../89-atlas-json/tickets/01-sprite-atlas-and-json-export.md) — toplu seçimdeki atlas ve JSON.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Birden çok seçilen onaylı revizyondan çıktılar tek dışa aktarma işlemiyle üretilir.
- [ ] Her sonuç seçilen varlık ve formatla eşleşir.
- [ ] PRD senaryosundaki atlas/JSON, PNG dizisi ve GIF seçimleri aynı işlemde ilgili teslim yazıcılarına yönlendirilir. Dosyaların formatları, adları ve kaynak revizyonları kontrol edilir.

[Phase Specification](../spec.md)
