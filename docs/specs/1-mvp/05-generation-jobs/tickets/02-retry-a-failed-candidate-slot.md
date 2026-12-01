# 02 — Retry a Failed Candidate Slot

**What to build:** Dört adaydan biri başarısız olursa yalnız o slota yeni Generation Attempt bağlanır; üç başarılı aday tekrar istenmez. Sağlayıcıya gönderilmiş ancak sonucu belirsiz istek otomatik tekrarlanmaz.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Yalnız başarısız sıra için aynı işte yeni deneme açılır; sonucu belirsiz istek otomatik tekrarlanmaz.
- [ ] Sahte sağlayıcı dört sıradan üçünü tamamlar. Yeniden denemede yalnız eksik sıra için yeni istek gözlenir.
- [ ] Kesin başarısız sıra kullanıcı yeniden denediğinde veya otomatik denemeye izin verildiğinde yeni Generation Attempt alır. İzin yokken kendiliğinden gönderim yapılmaz.

[Phase Specification](../spec.md)
