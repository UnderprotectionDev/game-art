# 01 — Masked Region Editing

**What to build:** PRD 0 maske desteğini doğruladıysa seçilen bölge yeniden üretilir ve seçim dışındaki RGBA değerleri korunur; doğrulanmadıysa özellik kullanılamaz gösterilir ve tam görsel düzenlemesi garantisiz ayrı işlem olarak sunulur.

**Blocked by:**

- [01.04 Record Supported Image Controls](../../../0-ai-access/01-ai-access-validation/tickets/04-record-supported-image-controls.md) — deneyde kaydedilen kontrol bazında destek sonuçları.
- [19.01 Prompt-Based Image Editing](../../../1-mvp/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) — prompt düzenlemesinden doğan yeni aday.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [01.04 Record Supported Image Controls](../../../0-ai-access/01-ai-access-validation/tickets/04-record-supported-image-controls.md) deney kaydı esas alınır. Maske doğrulanmışsa seçim dışı RGBA eşitliği aranır. Aksi durumda maske kullanılamaz gösterilir ve tam görsel düzenleme ayrı sunulur.

- [ ] Destek varsa 32×32 miğfer düzenlemesi konum kayması olmadan yerleşir ve yüz, kalkan, tüm seçim dışı RGBA pikselleri özgün sprite ile birebir karşılaştırılır.
- [ ] Destek yoksa kullanılamaz durum ve tam görsel düzenleme yedeği görülür.
- [ ] PRD 0 maske desteğini doğrularsa seçim dışındaki piksellerin korunması sınanır. Destek doğrulanmazsa kullanılamaz durum ve tam görsel düzenleme seçeneği sınanır.
- [ ] Maske destekleniyorsa gerçek Codex oturumunda miğferi düzenle. Son adayı 32×32 kaynağa yerleştirip seçim dışındaki tüm RGBA değerlerini karşılaştır.

[Phase Specification](../spec.md)
