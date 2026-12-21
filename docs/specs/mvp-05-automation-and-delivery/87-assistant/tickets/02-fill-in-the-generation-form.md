# 02 — Fill In the Generation Form

**What to build:** Sandık açılması için uygun reçete yoksa normal form doldurulur; kullanıcı tarif, sandık referansı ve kuralları onaylayıp Başlat'a basmadan iş gönderilmez.

**Blocked by:**

- [82.03 Run a Built-In Recipe from Its Short Form](../../82-recipes/tickets/03-run-a-built-in-recipe-from-its-short-form.md) — reçeteyi çalıştıran kısa form.
- [74.01 Review the Context Sent to a Job](../../../mvp-04-project-memory-and-library/74-generation-context/tickets/01-review-the-context-sent-to-a-job.md) — işe gönderilecek bağlamın görülebilir seçimleri.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] Uygun reçete yoksa üretim ekranı tarif, referans ve kurallarla dolu açılır.
- [ ] “Sandığa açılma animasyonu yap” isteğinde uygun reçete yoksa üretim ekranı tarif, sandık referansı ve proje kurallarıyla dolu açılır.
- [ ] Kullanıcı gönderilecek bağlamı görür; kullanıcı başlatmadan Codex’e istek gitmez.
- [ ] Ayşe formdan üretimi başlatıp sandığın açılma animasyonunu beğendiğinde çalıştırdığı zinciri reçete olarak kaydeder. Reçeteyi yeniden açtığında adımlar aynı sıradadır.

[Phase Specification](../spec.md)
