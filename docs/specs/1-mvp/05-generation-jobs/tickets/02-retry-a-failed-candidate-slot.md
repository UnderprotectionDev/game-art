# 02 — Retry a Failed Candidate Slot

**What to build:** Dört adaydan biri başarısız olursa yalnız o slota yeni Generation Attempt bağlanır; üç başarılı aday tekrar istenmez. Sağlayıcıya gönderilmiş ancak sonucu belirsiz istek otomatik tekrarlanmaz.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** implemented — 05.03/05.04 integration checks pending

- [x] Yalnız başarısız sıra için aynı işte yeni deneme açılır; sonucu belirsiz istek otomatik tekrarlanmaz.
- [x] Sahte sağlayıcı dört sıradan üçünü tamamlar. Yeniden denemede yalnız eksik sıra için yeni istek gözlenir.
- [x] Kesin başarısız sıra kullanıcı yeniden denediğinde veya otomatik denemeye izin verildiğinde yeni Generation Attempt alır. İzin yokken kendiliğinden gönderim yapılmaz.
- [x] Aday mevcut ancak turn tamamlanamadı durumunda otomatik retry yok; uzlaştırmadan yeni deneme yok. Kullanıcının açık yeni denemesi aynı slota bağlanır, ilk aday ve hash’i korunur.

## Yerel uygulama ve doğrulama (5 Aralık 2026, macOS arm64)

- Retry komutu açık Project, mevcut Job, Candidate Slot ve son terminal Generation Attempt kimliklerini taşır. Rust `jobs::retry` kesin hata, uzlaştırılmış belirsiz sonuç ve terminal sonucu eksik Candidate durumunda açık kullanıcı talebini kabul eder; Waiting, Running, CandidateAwaitingTurn, Succeeded ve PNG'siz Cancelled uygun değildir. Otomatik retry politikası tanımlanmadığı için otomatik gönderim yoktur.
- Tek FIFO yürütücü, komut işlenirken `storage/job_journal` üzerinden güncel Job snapshot'ını tekrar okur. Aynı slotun eski Attempt ID'sine ikinci komut yeni deneme açmaz; diğer slotların arada ilerleyen snapshot'ı kaybolmaz. Yeni Attempt gönderimden önce mevcut Job/Slot altında kalıcı kaydedilir. Kuyrukta henüz işlenmemiş açık retry komutu bir AI gönderimi değildir; kapanıştan sonra kendiliğinden tekrar oynatılmaz. Eski Source/Generation Record, Candidate ID, SHA ve terminal sonuç korunur. Önceki denemelerin önizlemesi aynı Job Detail yüzeyinde görünür.
- Tech Stack sahipliği: Rust retry uygunluğunu, yeni Attempt'i ve tek yazma lease'ini yönetir; mevcut SQLite job journal kalıcılık sınırıdır. napi-rs AsyncTask ince köprü, oRPC/Zod kesin kimlik sözleşmesi, TanStack Query mutation + mevcut polling UI durumunu taşır. Renderer domain kararı veya otomatik retry yapmaz; kullanıcı yeni AI isteği gönderdiğini görür. Yeni bağımlılık yok.
- 05.03/05.04 birleştirme seam'i: `retry_with_provider` enqueue öncesinde 05.04 `Jobs::ensure_submission_allowed()` kullanmalı. `run_retry`, güncel Job ve Attempt üstünden uygunluğu tekrar doğruladıktan sonra ve `run_slot` çağrısından önce 05.04 ortak `Jobs::preflight(&gate, provider)` kontrolünü kullanmalı; limit varken yeni Attempt veya gönderim yok. QueuedJob.retry, iptal ve limit sonrası devam yollarıyla birleştirilecek; limit continuation yalnız Waiting slotları çalıştırır, failed/unknown slotlara kendiliğinden yeni Attempt açmaz. 05.03 kapanış uzlaştırması terminal olmayan Attempt'i gerçek sonuç belirlenene kadar uygun saymaz.
- Rust fake provider: dört slottan üçü tamamlandı; yalnız S4 retry sonrası beşinci gönderimi aldı. Başarılı slotların kimlik ve kayıtları aynı; eski Attempt korunur, yeni ID ile S4 başarıya ulaşır. Belirsiz sonuçta gönderim sayısı açık eyleme kadar dört; açık retry yalnız o slota bağlanır. PNG mevcut/turn bekleniyor durumunda retry reddedildi; terminal hata sonrası açık retry ile ilk PNG, SHA, Generation Record byte'ları ve önizleme korundu. Diğer slot çalışırken kuyruklanan aynı retry'nin iki tesliminde tek yeni gönderim ve arada tamamlanan diğer slotun kaydı korundu.
- TS/Rust ortak retry girdi fixture'ı ve hata kodu, RTL görünür slot eylemi ve eski Candidate önizlemesi; paketlenmiş Electron sahte App-server senaryosunda klavyeyle S4 retry, Attempt geçmişi, 4 → 5 sağlayıcı isteği ve 4/4 başarı doğrulandı. Gerçek AI ve dağıtım yapılmadı.

- Doğrulama: `bun run verify` (Vitest 70/70, rapor 25/25, Rust workspace başarılı; gerçek-provider testleri ignored), `bun run package:smoke`, odaklı paketlenmiş ve dev Electron senaryoları (1/1 her biri), `bun run knip` ve `bun run workflow:lint` geçti. Hosted CI çalıştırılmadı.

[Phase Specification](../spec.md)
