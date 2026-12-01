# 01 — Intermediate Step Approval

**What to build:** Çok adımlı akış ara karar noktasında durur; kullanıcı sonucu inceleyip reddettiğinde sadece ilgili adım yeniden denenebilir, onay verene dek bağlı adımlar gönderilmez.

**Blocked by:**

- [81.01 Job Dependencies](../../81-job-dependencies/tickets/01-job-dependencies.md) — önkoşula bağlı iş yürütme.
- [82.02 Set Inputs for a Single Recipe Run](../../82-recipes/tickets/02-set-inputs-for-a-single-recipe-run.md) — Recipe Run’a özgü girdiler.
- [05.02 Retry a Failed Candidate Slot](../../../1-mvp/05-generation-jobs/tickets/02-retry-a-failed-candidate-slot.md) — eksik sıraya yeni deneme açma davranışı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Ara sonuç reddedildiğinde yalnız ilgili adım yeniden denenir.
- [ ] Kullanıcı onay verince bekleyen bağımlı işler devam eder.
- [ ] İş kayıtlarında onaydan önce gönderim olmadığı görülür.

[Phase Specification](../spec.md)
