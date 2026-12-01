# 01 — Quality Level Selection

**What to build:** PRD 0 kalite seçimini doğruladıysa kullanıcı GPT Image’ın sunduğu seviyelerden seçim yapar; doğrulanmadıysa kalite kontrolü kullanılamaz gösterilir ve yalnız bu yeteneğe bağlı kabul testi uygulanmaz.

**Blocked by:**

- [01.04 Record Supported Image Controls](../../../0-ai-access/01-ai-access-validation/tickets/04-record-supported-image-controls.md) — deneyde kaydedilen kontrol bazında destek sonuçları.
- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [01.04 Record Supported Image Controls](../../../0-ai-access/01-ai-access-validation/tickets/04-record-supported-image-controls.md) deney kaydı esas alınır. Yalnız doğrulanmış kalite seviyeleri sunulur. Destek belirsiz veya yoksa seçici kullanılamaz, varsayılan üretim sürer.

- [ ] PRD 0 kalite desteğini doğruladıysa doğrulanmış seviyelerden Hızlı taslak seçilip ilgili üretim girdisinde kullanıldığı görülür.
- [ ] Doğrulanmadıysa kalite seçici kullanılamaz gösterilir ve üretim varsayılan kaliteyle başlatılabilir.
- [ ] Aynı GPT Image modeli kullanılır; kalite desteğinin yokluğu diğer özellikleri engellemez, yalnız ilgili kabul testi atlanır.

[Phase Specification](../spec.md)
