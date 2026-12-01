# 01 — Fill In a Recipe Form

**What to build:** Goblin için de saldırı isteği doğru reçeteyi ve karakter alanını seçer, kullanıcının göndereceği bağlamı görünür kılar.

**Blocked by:**

- [82.03 Run a Built-In Recipe from Its Short Form](../../82-recipes/tickets/03-run-a-built-in-recipe-from-its-short-form.md) — reçeteyi çalıştıran kısa form.
- [74.01 Review the Context Sent to a Job](../../74-generation-context/tickets/01-review-the-context-sent-to-a-job.md) — işe gönderilecek bağlamın görülebilir seçimleri.
- [83.02 Choose Editable Inputs and the Deliverable](../../83-node-editor/tickets/02-choose-editable-inputs-and-the-deliverable.md) — kısa formda açılacak kayıtlı saldırı reçetesi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Uygun reçetenin kısa formu seçili girdilerle açılır ve iş kullanıcı başlatmadan gönderilmez.
- [ ] “Goblin için de saldırı animasyonu yap” isteği saldırı reçetesinin kısa formunu goblin seçili olarak açar; kullanıcı gönderilecek referansları ve kuralları görür.
- [ ] İş kayıtları, kullanıcı “Başlat”a basmadan Codex’e üretim isteği gönderilmediğini gösterir; başlatılan iş formdan başlatılan işlerle aynı kayda düşer.
- [ ] Kullanıcı Başlat’a basmadan görsel üretimi için Generation Job veya sağlayıcı gönderimi oluşmaz. Formu doldurma ile görsel üretme ayrı işlemler olarak izlenir.

[Phase Specification](../spec.md)
