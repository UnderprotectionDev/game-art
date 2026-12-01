# 03 — Handle Cancellation, Shutdown, and Logging

**What to build:** İptal isteği çalışan işe iletilir; kalıcı iş günlüğü, doğrulanmış dosyalar ve tamamlanmış adaylar yeniden açılışta uzlaştırılır.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kalıcı günlük yeniden açılışta diskteki sonuçlarla uzlaştırılır; iptal veya kapanış başarılı adayları kaybettirmez.
- [ ] Kullanıcıya gösterilen hata iş günlüğündeki kayıtla aynı kimliği taşır; loglarda oturum anahtarı, varsayılan olarak ham prompt ve görsel içeriği bulunmaz.
- [ ] PNG yazıldıktan sonra ve günlük tamamlanmadan önce işçi zorla kapatılırsa, yeniden açılışta doğrulanmış dosya tamamlanmış aday olarak uzlaştırılır; doğrulanmamış geçici dosya son konumda görünmez.
- [ ] İşçiyi sağlayıcıya gönderimden hemen önce ve sonra ayrı ayrı kapat. Yeniden açılışta günlük ve sağlayıcı isteklerini karşılaştır. Gönderildiği belirsiz bir istek otomatik tekrarlanmaz. Proje başka cihaza taşınırsa eski cihazdaki bekleyen işler başlamaz.

[Phase Specification](../spec.md)
