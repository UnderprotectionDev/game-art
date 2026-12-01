# 05 — Background Generation Jobs and Retries

## Problem Statement

Dört adaydan biri kesildiğinde diğerlerini kaybetmek veya aynı istek için yeniden kota harcamak istemiyorum.

## Solution

Generation Job arka planda yürür; Candidate Slot ve Generation Attempt ayrı izlenir. Kısmi hata, iptal, kapanış ve kullanım limitinde tamamlanan sonuçlar korunur.

## User Stories

1. Oyun geliştiricisi olarak her aday sırasını izlemek istiyorum. Böylece iş sürerken tamamlananları görebilirim.
2. Oyun geliştiricisi olarak yalnız başarısız sırayı yeniden denemek istiyorum. Böylece başarılı sonuçları koruyabilirim.
3. Oyun geliştiricisi olarak iptalden veya kapanıştan sonra sonuçları görmek istiyorum. Böylece hangi dosyanın kullanılabilir olduğunu anlayabilirim.
4. Oyun geliştiricisi olarak limit dolduğunda gönderimi durdurmak istiyorum. Böylece elde ettiğim adaylarla devam edebilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

İş başlatma, iptal, durum geçişleri ve yeniden açılışta kurtarma Rust’ta tek yerde yürütülür. Kullanıcının hata durumu iş kaydıyla ilişkilendirilir; loglara oturum anahtarları veya varsayılan olarak ham prompt ve görsel içeriği yazılmaz. Geçici çıktı doğrulandıktan sonra son konumuna taşınır, günlük dosya sonucuyla uzlaştırılır.

### Track Queue and Candidate Slot Progress

Generation Job başlatılırken istenen aday sayısına göre Candidate Slot oluşturulur, her slotun ilerlemesi diğerlerinden bağımsızdır.

Kalıcı iş kimliği, ilerleme ve aday sıraları görünür; aynı istek kimliği yalnız bir iş oluşturur.

### Retry a Failed Candidate Slot

Dört adaydan biri başarısız olursa yalnız o slota yeni Generation Attempt bağlanır; üç başarılı aday tekrar istenmez. Sağlayıcıya gönderilmiş ancak sonucu belirsiz istek otomatik tekrarlanmaz.

Yalnız başarısız sıra için aynı işte yeni deneme açılır; sonucu belirsiz istek otomatik tekrarlanmaz.

### Handle Cancellation, Shutdown, and Logging

İptal isteği çalışan işe iletilir; kalıcı iş günlüğü, doğrulanmış dosyalar ve tamamlanmış adaylar yeniden açılışta uzlaştırılır.

Kalıcı günlük yeniden açılışta diskteki sonuçlarla uzlaştırılır; iptal veya kapanış başarılı adayları kaybettirmez.

### Stop Submissions at the Usage Limit

ChatGPT plan limiti dolduğunda gönderim durur; alınmış PNG'ler kullanılabilir ve varsa limit sıfırlanma zamanı gösterilir.

Plan limiti dolunca biten adaylar korunur, otomatik deneme durur ve varsa sıfırlanma zamanı gösterilir.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. İş hataları sahte sağlayıcıyla tekrarlanır. Gerçek erişim kanıtı PRD 0 deneyinden gelir.

- Dört sıralı tek işte üç başarılı aday ve bir hata oluşturulur; sadece eksik sıraya yeni deneme açılır. İptal, çökme ve limit senaryolarından sonra başarılı dosyalar korunur, belirsiz gönderim tekrarlanmaz.
- İlk süreçte bir aday sırası için istek sürerken ikinci süreç aynı projede yazmayı dener. İş günlüğü ve sağlayıcının aldığı istekler karşılaştırılır. İkinci süreç yeni bir deneme veya ikinci bir AI isteği oluşturamaz.
- Kısmi başarı, iptal, limit ve kapanış durumları sahte sağlayıcıyla tekrarlanır. Gerçek Codex yolundan gelen adayların aynı iş günlüğüne kaydı AI ile aday üretiminde doğrulanır.
- Araç durumu önceden sorgulanamıyorsa sahte sağlayıcıyla ilk işin başarı ve araç hatası sonuçları denenir. Bağlantı ekranı sonucu yansıtır. Gerçek sağlayıcıyla aynı davranış 06.02’de doğrulanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `jobs`, `storage/job_journal` ve `generation/providers` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada sahte sağlayıcıyla dört adaylı işte üç başarı, bir hata ve yalnız hatalı sıranın yeniden denenmesi.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 04’ün proje fixture’ları; sahte sağlayıcı ve küçük PNG fixture’ları bu fazda kurulur.

## Out of Scope

- İş günlüğü cihazdaki ayrı SQLite dosyasında kalıcıdır; ürün kararı Rust çekirdeğindedir. Reçete çalıştırma veya farklı üretim istekleri arasında genel tekrar önleme bu faz değildir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/05-generation-jobs/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Track Queue and Candidate Slot Progress](tickets/01-track-queue-and-candidate-slot-progress.md)
- [02 — Retry a Failed Candidate Slot](tickets/02-retry-a-failed-candidate-slot.md)
- [03 — Handle Cancellation, Shutdown, and Logging](tickets/03-handle-cancellation-shutdown-and-logging.md)
- [04 — Stop Submissions at the Usage Limit](tickets/04-stop-submissions-at-the-usage-limit.md)
