# 01 — Fill In a Recipe Form

**What to build:** Goblin için de saldırı isteği doğru reçeteyi ve karakter alanını seçer, kullanıcının göndereceği bağlamı görünür kılar.

**Blocked by:**

- [82.03 Run a Built-In Recipe from Its Short Form](../../82-recipes/tickets/03-run-a-built-in-recipe-from-its-short-form.md) — reçeteyi çalıştıran kısa form.
- [74.01 Review the Context Sent to a Job](../../../mvp-04-project-memory-and-library/74-generation-context/tickets/01-review-the-context-sent-to-a-job.md) — işe gönderilecek bağlamın görülebilir seçimleri.
- [83.02 Choose Editable Inputs and the Deliverable](../../83-node-editor/tickets/02-choose-editable-inputs-and-the-deliverable.md) — kısa formda açılacak kayıtlı saldırı reçetesi.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] Uygun reçetenin kısa formu seçili girdilerle açılır ve iş kullanıcı başlatmadan gönderilmez.
- [ ] “Goblin için de saldırı animasyonu yap” isteği saldırı reçetesinin kısa formunu goblin seçili olarak açar; kullanıcı gönderilecek referansları ve kuralları görür.
- [ ] İş kayıtları, kullanıcı “Başlat”a basmadan Codex’e üretim isteği gönderilmediğini gösterir; başlatılan iş formdan başlatılan işlerle aynı kayda düşer.
- [ ] Kullanıcı Başlat’a basmadan görsel üretimi için Generation Job veya sağlayıcı gönderimi oluşmaz. Formu doldurma ile görsel üretme ayrı işlemler olarak izlenir.

[Phase Specification](../spec.md)
