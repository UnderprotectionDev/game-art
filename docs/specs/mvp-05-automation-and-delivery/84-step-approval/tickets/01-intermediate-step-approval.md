# 01 — Intermediate Step Approval

**What to build:** Çok adımlı akış ara karar noktasında durur; kullanıcı sonucu inceleyip reddettiğinde sadece ilgili adım yeniden denenebilir, onay verene dek bağlı adımlar gönderilmez.

**Blocked by:**

- [81.01 Job Dependencies](../../81-job-dependencies/tickets/01-job-dependencies.md) — önkoşula bağlı iş yürütme.
- [82.02 Set Inputs for a Single Recipe Run](../../82-recipes/tickets/02-set-inputs-for-a-single-recipe-run.md) — Recipe Run’a özgü girdiler.
- [05.02 Retry a Failed Candidate Slot](../../../mvp-01-single-image-production/05-generation-jobs/tickets/02-retry-a-failed-candidate-slot.md) — eksik sıraya yeni deneme açma davranışı.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] Ara sonuç reddedildiğinde yalnız ilgili adım yeniden denenir.
- [ ] Kullanıcı onay verince bekleyen bağımlı işler devam eder.
- [ ] İş kayıtlarında onaydan önce gönderim olmadığı görülür.

[Phase Specification](../spec.md)
