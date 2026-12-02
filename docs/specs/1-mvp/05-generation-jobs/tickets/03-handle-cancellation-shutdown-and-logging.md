# 03 — Handle Cancellation, Shutdown, and Logging

**What to build:** İptal isteği çalışan işe iletilir; kalıcı iş günlüğü, doğrulanmış dosyalar ve tamamlanmış adaylar yeniden açılışta uzlaştırılır.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** ready-for-agent

- [ ] Kalıcı günlük yeniden açılışta diskteki sonuçlarla uzlaştırılır; iptal veya kapanış başarılı adayları kaybettirmez.
- [ ] Kullanıcıya gösterilen hata iş günlüğündeki kayıtla aynı kimliği taşır; loglarda oturum anahtarı, varsayılan olarak ham prompt ve görsel içeriği bulunmaz.
- [ ] PNG yazıldıktan sonra ve günlük tamamlanmadan önce işçi zorla kapatılırsa, yeniden açılışta doğrulanmış dosya aday mevcut/turn tamamlanamadı olarak uzlaştırılır; kayıtlı başarılı terminal varsa başarı korunur; doğrulanmamış geçici dosya son konumda görünmez.
- [ ] İşçiyi sağlayıcıya gönderimden hemen önce ve sonra ayrı ayrı kapat. Yeniden açılışta günlük ve sağlayıcı isteklerini karşılaştır. Gönderildiği belirsiz bir istek otomatik tekrarlanmaz. Proje başka cihaza taşınırsa eski cihazdaki bekleyen işler başlamaz.
- [ ] Final PNG alındıktan sonra terminal olay gelmeyen senaryoda sınırlandırılmış bekleme/iptal ve yeniden açılışta doğrulanmış PNG aynen korunur; yeni sağlayıcı isteği açılmaz.
- [ ] Sahte sağlayıcıyla araç tamamlanmış ama turn timeout/interrupted, bozuk PNG, tekrar eden bildirim ve işçi kapanışı senaryoları denenir; yalnız doğrulanan özgün PNG korunur. Geç gelen olay ikinci yazanı veya yeniden isteği tetiklemez.
- [ ] Sahte saatle yapılandırılmış grace/interrupt/kapanış süreleri boyunca tek interrupt, sonlu kapanış, diğer denemelerin uzlaştırılması ve 0 otomatik yeni AI isteği doğrulanır; ilk varsayılanlar 5+5+5 sn.

[Phase Specification](../spec.md)
