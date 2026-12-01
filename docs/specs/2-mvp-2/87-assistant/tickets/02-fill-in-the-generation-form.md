# 02 — Fill In the Generation Form

**What to build:** Sandık açılması için uygun reçete yoksa normal form doldurulur; kullanıcı tarif, sandık referansı ve kuralları onaylayıp Başlat'a basmadan iş gönderilmez.

**Blocked by:**

- [82.03 Run a Built-In Recipe from Its Short Form](../../82-recipes/tickets/03-run-a-built-in-recipe-from-its-short-form.md) — reçeteyi çalıştıran kısa form.
- [74.01 Review the Context Sent to a Job](../../74-generation-context/tickets/01-review-the-context-sent-to-a-job.md) — işe gönderilecek bağlamın görülebilir seçimleri.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Uygun reçete yoksa üretim ekranı tarif, referans ve kurallarla dolu açılır.
- [ ] “Sandığa açılma animasyonu yap” isteğinde uygun reçete yoksa üretim ekranı tarif, sandık referansı ve proje kurallarıyla dolu açılır.
- [ ] Kullanıcı gönderilecek bağlamı görür; kullanıcı başlatmadan Codex’e istek gitmez.
- [ ] Ayşe formdan üretimi başlatıp sandığın açılma animasyonunu beğendiğinde çalıştırdığı zinciri reçete olarak kaydeder. Reçeteyi yeniden açtığında adımlar aynı sıradadır.

[Phase Specification](../spec.md)
