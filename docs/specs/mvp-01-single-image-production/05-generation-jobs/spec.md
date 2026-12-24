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

İş başlatma, iptal, durum geçişleri ve yeniden açılışta kurtarma Rust’ta tek yerde yürütülür. Kullanıcının hata durumu iş kaydıyla ilişkilendirilir; loglara oturum anahtarları veya varsayılan olarak ham prompt ve görsel içeriği yazılmaz. Geçici çıktı doğrulandıktan sonra son konumuna taşınır, günlük dosya sonucuyla uzlaştırılır.

### Track Queue and Candidate Slot Progress

Generation Job başlatılırken istenen aday sayısına göre Candidate Slot oluşturulur, her slotun ilerlemesi diğerlerinden bağımsızdır.

Kalıcı iş kimliği, ilerleme ve aday sıraları görünür; aynı istek kimliği yalnız bir iş oluşturur.

### Retry a Failed Candidate Slot

Dört adaydan biri başarısız olursa yalnız o slota yeni Generation Attempt bağlanır; üç başarılı aday tekrar istenmez. Sağlayıcıya gönderilmiş ancak sonucu belirsiz istek otomatik tekrarlanmaz.

Yalnız başarısız sıra için aynı işte yeni deneme açılır; sonucu belirsiz istek otomatik tekrarlanmaz. MVP 1’de otomatik yeniden deneme yoktur, her denemeyi kullanıcı başlatır.

### Handle Cancellation, Shutdown, and Logging

İptal isteği çalışan işe iletilir; kalıcı iş günlüğü, doğrulanmış dosyalar ve tamamlanmış adaylar yeniden açılışta uzlaştırılır.

Kalıcı günlük yeniden açılışta diskteki sonuçlarla uzlaştırılır; iptal veya kapanış başarılı adayları kaybettirmez.

### Stop Submissions at the Usage Limit

ChatGPT plan limiti dolduğunda gönderim durur; alınmış PNG'ler kullanılabilir ve varsa limit sıfırlanma zamanı gösterilir.

Plan limiti dolunca biten adaylar korunur, yeni gönderim yapılmaz ve varsa sıfırlanma zamanı gösterilir.

### Uygulama kuralları

Her Candidate Slot için bağımsız App-server turn ve Generation Attempt tutulur; iş kimliği, aday sırası, thread/turn ve imageGeneration kimliği eşlenir. Belgelenmiş thread/start ve turn/start ile bir gerçek final görüntü talep edilir. item/started araç başlangıcını, item/completed yalnız imageGeneration status=completed ile doğrulanmış çıktı yolunu bildirir. Yalnız eşleştirilen olayın sağlayıcı tarafından bildirilen, beklenen yerel artifact konumundaki PNG yolu kabul edilir; kullanıcı girdisi veya ajan metnindeki rastgele dosya yolları okunmaz. Sağlayıcı özgün dosyasına dokunmadan proje içi geçici kopya alınır, decode/ölçü/SHA doğrulanır ve aynı dosya sisteminde atomik rename ile saklanır. Başka turn’e ait veya yinelenen olay yeni aday oluşturmaz; eksik/bozuk PNG başarı değildir.

Doğrulanmış araç PNG’si hazır olduğunda Source korunur ve kullanıcıya incelenebilir Candidate gösterilir. Slot durumu aşağıdaki değerlerden biridir; bağlı Attempt’in gerçek terminal sonucu ayrıca tutulur: bekliyor, çalışıyor, doğrulanmış aday/turn bekleniyor, başarılı, aday mevcut/turn tamamlanamadı, başarısız (PNG yok ve kesin hata), sonucu belirsiz (PNG yok ve teslim bilinmiyor), iptal edildi (PNG yok), yerel hazırlık tamamlanamadı (Source kayıtlı, Palette Lock bitmedi). PNG ve başarılı terminal birlikte başarıdır; terminal başarı fakat PNG yok/bozuk ise başarısızdır. Doğrulanmış aday/turn bekleniyor veya aday mevcut/turn tamamlanamadı durumunda aday kullanıcı tarafından incelenebilir ve onaylanabilir; onay Attempt sonucunu değiştirmez. Bu slot için otomatik yeniden deneme yoktur; terminal olmayan deneme uzlaştırılmadan yeni deneme başlamaz, sonrasında kullanıcı açıkça isteyebilir ve eski aday korunur. turn/completed ayrı terminal koşuldur; terminal hata, timeout veya interrupted durumunda iş tam başarı sayılmaz, fakat eldeki PNG silinmez veya otomatik yeniden üretilmez. PNG doğrulanınca başlayan grace süresi varsayılan 5 sn, tek belgelenmiş turn/interrupt sonrası terminal bekleme 5 sn, alt süreç nazik kapanış süresi 5 sn; sonrasında yalnız sahip olunan süreç sonlandırılır. Gerekirse diğer etkilenmiş denemeler ayrı uzlaştırılır. Yalnız PNG doğrulandıktan sonraki grace/interrupt/nazik kapanış sürecinin ilk varsayılan üst sınırı toplam 15 sn’dir; normal görsel üretimi için 15 sn sınır yoktur. PNG gelmeden önceki genel turn zaman aşımı ayrı ölçülüp uygulama sırasında belirlenir. Her iki politika tek sürümlü sağlayıcı yapılandırmasında pozitif sonlu değerlerle tutulur ve sahte saatle sınanır. Gecikme, iptal ve kota nedenleri ayrı durumlardır; sahte yüzde veya sahte ara görüntü yoktur. Kaydedilmiş artifact ile iş günlüğü açılışta hash üzerinden uzlaştırılır. Belirsiz gönderim otomatik tekrar edilmez; kullanıcı korunmuş adayı inceleyebilir veya açıkça yeni deneme başlatır. Başarılı slotlar yeniden denenmez; açık yeni üretim gerekiyorsa ayrı Generation Job açılır. account/rateLimits/read ve account/rateLimits/updated ile sağlayıcının güncel limit durumu ve varsa reset zamanı alınır; gerçek limit hatasında veya ilgili limitin dolduğu doğrulanınca yeni AI gönderimleri engellenir; kota bilgisinin alınamaması tek başına üretim başarısı ya da kota doldu anlamına gelmez. Reset alanı yoksa tahmini zaman gösterilmez. Limit bloğu kaldırılmadan yeni gönderim/retry yoktur; yeniden sorgulama veya doğrulanmış güncelleme sonrası kullanıcı açıkça devam eder. Kayıt alanları [Generation Record sözleşmesine](../17-library/spec.md#generation-record-sözleşmesi) uyar.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. İş hataları sahte sağlayıcıyla tekrarlanır. Gerçek erişim ve araç/turn olayları izinli App-server oturumunda ürün kabulünde doğrulanır.

- Dört sıralı tek işte üç başarılı aday ve bir hata oluşturulur; sadece eksik sıraya yeni deneme açılır. İptal, çökme ve limit senaryolarından sonra başarılı dosyalar korunur, belirsiz gönderim tekrarlanmaz.
- İlk süreçte bir aday sırası için istek sürerken ikinci süreç aynı projede yazmayı dener. İş günlüğü ve sağlayıcının aldığı istekler karşılaştırılır. İkinci süreç yeni bir deneme veya ikinci bir AI isteği oluşturamaz.
- Kısmi başarı, iptal, limit ve kapanış durumları sahte sağlayıcıyla tekrarlanır. Gerçek Codex yolundan gelen adayların aynı iş günlüğüne kaydı AI ile aday üretiminde doğrulanır.
- Araç durumu önceden sorgulanamıyorsa sahte sağlayıcıyla ilk işin başarı ve araç hatası sonuçları denenir. Bağlantı ekranı sonucu yansıtır. [06.02 gerçek sağlayıcı kabulünde](../06-generation/tickets/02-generate-multiple-candidates-from-text.md) aynı davranış sabit bir metinle başlatılan ilk iş üzerinden doğrulanır.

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

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Track Queue and Candidate Slot Progress](tickets/01-track-queue-and-candidate-slot-progress.md)
- [02 — Retry a Failed Candidate Slot](tickets/02-retry-a-failed-candidate-slot.md)
- [03 — Handle Cancellation, Shutdown, and Logging](tickets/03-handle-cancellation-shutdown-and-logging.md)
- [04 — Stop Submissions at the Usage Limit](tickets/04-stop-submissions-at-the-usage-limit.md)
