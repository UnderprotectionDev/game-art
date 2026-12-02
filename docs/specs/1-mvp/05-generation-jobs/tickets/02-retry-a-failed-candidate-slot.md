# 02 — Retry a Failed Candidate Slot

**What to build:** Dört adaydan biri başarısız olursa yalnız o slota yeni Generation Attempt bağlanır; üç başarılı aday tekrar istenmez. Sağlayıcıya gönderilmiş ancak sonucu belirsiz istek otomatik tekrarlanmaz.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** ready-for-agent

- [ ] Yalnız başarısız sıra için aynı işte yeni deneme açılır; sonucu belirsiz istek otomatik tekrarlanmaz.
- [ ] Sahte sağlayıcı dört sıradan üçünü tamamlar. Yeniden denemede yalnız eksik sıra için yeni istek gözlenir.
- [ ] Kesin başarısız sıra kullanıcı yeniden denediğinde veya otomatik denemeye izin verildiğinde yeni Generation Attempt alır. İzin yokken kendiliğinden gönderim yapılmaz.
- [ ] Aday mevcut ancak turn tamamlanamadı durumunda otomatik retry yok; uzlaştırmadan yeni deneme yok. Kullanıcının açık yeni denemesi aynı slota bağlanır, ilk aday ve hash’i korunur.

[Phase Specification](../spec.md)
