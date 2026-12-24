# 04 — Stop Submissions at the Usage Limit

**What to build:** ChatGPT plan limiti dolduğunda gönderim durur; alınmış PNG'ler kullanılabilir ve varsa limit sıfırlanma zamanı gösterilir.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** completed

- [x] Plan limiti dolunca biten adaylar korunur, yeni gönderim yapılmaz ve varsa sıfırlanma zamanı gösterilir.
- [x] Sahte sağlayıcı limit döndürdüğünde yeni istek gönderilmez.
- [x] account/rateLimits/read ve account/rateLimits/updated sahte sağlayıcıda reset zamanı olan/olmayan cevaplarla sınanır. İkincisinde yalnız limit mesajı, uydurma zaman yok; blok sırasında sıfır gönderim, doğrulanmış açılma sonrası kullanıcı onayıyla devam.

## Yerel uygulama ve doğrulama (5 Aralık 2026, macOS arm64)

- Rust `jobs::usage_limit` mevcut worker'da hesap-geneli gönderim kapısının sahibidir. Doğrulanmış dolu limit yeni Job ve Retry komutlarını engeller; FIFO worker her yeni Attempt öncesinde salt okunur sağlayıcı kontrolü yapar. Kota bilgisi alınamadığında yeni bir limit veya açılma varsayılmaz. Limit hatasının kendisi kanıttır. Reset Unix zamanı sağlayıcıdan gelir; alan yok/geçersizse zaman gösterilmez, zaman geçince otomatik gönderim yapılmaz.
- App-server adaptörü `account/rateLimits/read` ve korelasyonlu `account/rateLimits/updated`, imageGeneration failure ve turn usage-limit hatalarını işler. Rolling bildirim sparse olduğu için eksik alan açılma kanıtı değildir; Recheck güncel tam cevap ile doğrular. Açılma doğrulansa da kapı açık kullanıcı Continue eylemine kadar kapalıdır.
- Continue mevcut Project'te yalnız daha önce hiç gönderilmemiş Waiting slotları aynı Job altında yeniden kuyruğa alır. FIFO en güncel journal kaydını okur; başarılı, başarısız, sonucu belirsiz, iptal edilmiş ve doğrulanmış Candidate içeren Attempt otomatik tekrarlanmaz. Retry ayrı açık eylemdir. Tamamlanan PNG/Generation Record ve Candidate önizleme kalır.
- Tech Stack: Rust Job gate ve sağlayıcı adapter'ı; mevcut SQLite Job Journal snapshot'ı ve ownership lease; napi-rs ince AsyncTask; oRPC/Zod durum ve hata sözleşmesi; TanStack Query polling/mutation; 05.4 yüzeyinde İngilizce limit mesajı, bildirilen reset, Recheck ve Continue. Renderer iş kuralı veya tahmini reset üretmez. Yeni bağımlılık yok.
- 05.02/05.03 entegrasyonu tamamlandı: Retry hem enqueue hem FIFO preflight aşamasında kapıyı kontrol eder. Close veya Cancel ile iptal edilmiş Waiting slotlar Continue sonrası canlanmaz. Journal v3, v2’den gelen cihaz-geneli Usage Limit durumunu ve sağlayıcının bildirdiği ilgili image quota bucket kimliğini kaydeder; doğrulanmış limit bloğu ve Awaiting Continuation iş motoru yeniden kurulduğunda korunur. Kota güncellemesinden önce ayrı kurtarma kaydı yazılır. SQLite yazımı reddedilirse diğer süreçler ve yeni açılışlar gönderimi durdurur. [Kota testleri](../../../../../crates/core/tests/usage_limits.rs). Bilinmeyen metadata veya yalnız genel Codex bucket bilgisi, önceki image bucket bloğunu açmaz. Yeniden doğrulama ve açık Continue gerekir. Açıkça kapatılan Project'in bekleyen slotları iptal edilir; çöküşte kota nedeniyle bekleyen slotlar yalnız açık Continue ile gönderilir.
- Sahte App-server testleri: read/update için bilinen ve bilinmeyen reset; gerçek turn usage-limit hatası; sırasıyla 0 veya 1 gönderimden sonra durma; ilk doğrulanmış PNG'nin okunabilmesi; başarılı Recheck sonrası gönderim sayısının değişmemesi; açık Continue ile yalnız Waiting slotların toplam dört isteğe ulaşması. Sahte sağlayıcıda recheck başarısızsa kapı kalır, enqueue ve worker retry preflight testleri; Rust/TS ortak durum/error fixture'ı ve RTL limit/recheck/continue görünümü.
- Paketlenmiş Electron sahte sağlayıcı akışında limit öncesi 5 istek ve 4/4 aday; dolu read ve Recheck boyunca 5; açık klavye Continue sonrası 7; PNG'ler kullanılabilir. Gerçek AI çağrısı ve dağıtım yapılmadı.

- Doğrulama: `bun run verify` (Vitest 73/73, rapor 25/25, Rust workspace başarılı; gerçek-provider testleri ignored), `bun run package:smoke`, odaklı paketlenmiş Electron senaryosu (1/1), `bun run knip`, `bun run workflow:lint` geçti. Hosted CI çalıştırılmadı.

Son entegrasyon doğrulaması: [05.03 doğrulama kaydı](03-handle-cancellation-shutdown-and-logging.md#entegrasyon-inceleme-düzeltmeleri). Image bucket kimliği ile engine/Project/Connection yeniden açılışı, eksik ve tam quota metadata ile Recheck ve açık Continue sahte App-server üzerinden ayrıca sınandı.

**Entegrasyon teslim doğrulaması (macOS arm64, `db83373`):** Review düzeltmeleriyle aynı kod üzerinde `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (9 geçti, 1 dev-only atlandı), `bun run test:electron` (10/10), `bun run knip` ve `bun run workflow:lint` geçti. Hosted CI veya gerçek AI çağrısı yapılmadı. Ticket kabul kutuları ve ilgili entegrasyon kontrolleri doğrulandı.

## Paper 02 / 05.4 entegrasyonu (11 Aralık 2026)

- Mevcut Rust quota okuma/bildirim adaptörü ekranda gerçek pencere yüzdelerini ve yalnız bildirilen reset zamanlarını taşır. Tanıda pozitif kota dolumu job gate'ini durdurur; genel tanı okuması blok açmaz. Unknown ile 0% ayrı. Jobs, Generate ve AI Connection ortak 05.4 notice kullanır.
- Rust ve paketlenmiş Electron testleri tanıdan gelen dolu kota, scope'lu Recheck, yeniden açılan kota, açık Continue, ve kendiliğinden yeni Job oluşmamasını doğruladı. Gerçek hesap kotası harcanmadı.

**Güncel durum (24 Aralık 2026, #163 ve #164):** İş günlüğü v4 sürümündedir. Kota durumu artık cihaza değil ChatGPT hesabına aittir. Başka hesaba geçildiğinde önceki hesabın durumu saklanır ve o hesaba dönülünce geri gelir. Hiç gönderilmemiş slotlar kota açıkken de açık Continue ile sürdürülür. MVP 1’de otomatik yeniden deneme yoktur.

[Phase Specification](../spec.md)
