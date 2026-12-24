# 03 — Codex Connection and Status Checks

## Problem Statement

Finder’dan açılan uygulamada başarısız bir AI bağlantısının nedeni belirsiz kalabilir.

## Solution

Uygulama macOS’ta Codex kurulumunu, sürümünü, ChatGPT oturumunu ve görsel aracını denetler; her sorunlu durumda kullanıcıya uygulanabilir yönlendirme sunar. Ayrı GameArtCraft hesabı veya AI aboneliği yoktur.

## User Stories

1. Oyun geliştiricisi olarak kurulumu ve sürümü tanılamak istiyorum. Böylece gerekirse doğru CLI konumunu seçebilirim.
2. Oyun geliştiricisi olarak ChatGPT oturumu açmak istiyorum. Böylece kendi planımla çalışabilirim.
3. Oyun geliştiricisi olarak görsel aracının durumunu görmek istiyorum. Böylece üretime başlayıp başlayamayacağımı anlayabilirim.

## Implementation Decisions

AI erişim başlangıç koşulu [Ürün kararları](../../../prd/decisions.md) belgesindedir.

MVP’ye geçildiğinde ilk masaüstü akışı, kabul edilen Electron ile paketlenen React/TypeScript editörü, ayrı çalışan utilityProcess ve Rust çekirdeği sınırlarını kurar. Rust çekirdeği yerel stdio App-server sürecinin, JSON-RPC protokolünün ve ürün işlerinin sahibi kalır; SDK bağımlılığı veya ayrı ağ sunucusu gerekmez. Renderer sandbox/context isolation, izinli preload ve oRPC/Zod/MessagePort ürün komutları üzerinden yerel süreç iletişimi korunur. Bun/Cargo workspace, kilit dosyaları, onaylı bağımlılıklar ve sağlayıcıdan bağımsız iskelet [başlangıç envanterine](../../../tech-stack.md#başlangıç-kurulum-envanteri) göre hazırlanır. Ürün modülleri ilgili teslim diliminde oluşturulur.

### Diagnose Installation, Version, and Session Issues

Mac'te kurulu CLI'nin sürümü ve erişilebilir konumu tanılanır; Finder'dan açılışta bulunmayan kurulum için kullanıcı yol seçebilir.

Kurulu değil, uyumsuz sürüm/protokol, API anahtarlı oturum ve süresi dolmuş giriş durumlarının her biri uygulanabilir mesajla ayrılır.

### Sign In with ChatGPT

Girişi kullanıcı Terminal'de `codex login` ile kendi ChatGPT hesabıyla yapar; bağlantı için yeni bir GameArtCraft hesabı veya API anahtarı istenmez.

Oturum yoksa uygulama kopyalanabilir `codex login` komutunu gösterir. Kullanıcı girişten sonra Recheck ile oturumu yeniden tanılar. Uygulama giriş başlatmaz ve tarayıcı açmaz.

### Verify Image Tool Availability

Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır. Sorgulanamıyorsa kullanıcı ilk üretimle doğrulanacağını görür. İlk işin sonucu bağlantı durumunu günceller.

### Desktop Walking Skeleton

Depo henüz boş olduğu için ilk MVP dilimi uçtan uca iskelettir: Electron main, sandbox renderer ve preload, utilityProcess işçisi, napi-rs ile Rust çekirdeği ve oRPC MessagePort üzerinden tek bir gidiş-dönüş komutu. `verify` komutu, ana CI işleri ve imzasız paket duman testi bu dilimde kurulur; imzalı/notarize dağıtım 21.03’te doğrulanır. Diğer bütün MVP ticket’ları bu iskeletin üzerine kurulur.

### Uygulama kuralları

Rust sağlayıcı adaptörü, kurulu macOS Codex binary’sinden belgelenmiş yerel App-server stdio sürecini açar. JSON-RPC satırları istek kimliğiyle eşlenir, bildirimler ayrı işlenir; stderr ayrı boşaltılır; yalnız sınırlı tamponla byte sayısı ve kapanış durumu tutulur, ham içerik loglanmaz. İlk bağlantıda initialize/initialized, account/read (ChatGPT hesap türü) ve modelProvider/capabilities/read çalışır. Geçici capability RPC hatası başarılı hesap tanısını silmez; capability hatası ayrı gösterilir, tekrar kontrol istenir ve üretim hazır sayılmaz. Uyumsuz yöntem/şema/zarf ve kapanan süreç fail-closed kalır. Genel imageGeneration kabiliyeti turn içinde aracın mevcut olacağını garanti etmez; gerçek araç sonucu bağlantı durumunu günceller. Kurulum, desteklenmeyen sürüm/protokol, başlatma, oturumsuz/API-key, limit ve araç yokluğu ayrılır. Üyelik kullanım limitleri için belgelenmiş account/rateLimits/read ve account/rateLimits/updated kullanılır; 05 davranışın sahibidir. Metin turn’ü ile yapılandırılmış outputSchema kabiliyeti görsel araçtan bağımsızdır; MVP 3 font kapsamı içinde geçerli şema ve gerçek sonuçla doğrulanır, native görsel kontrolü değildir. Finder başlatmasında kullanıcı binary yolunu seçebilir.

Kimlik doğrulama ve yenileme Codex'e bırakılır; anahtar/token okunmaz, dış erişime açık listener, özel endpoint, API-key fallback veya SDK bağımlılığı eklenmez. Sağlayıcıya gönderimde ChatGPT hesap türü doğrulanır, ayrı API-key/base URL ortam değişkenleri alt sürece taşınmaz. Kullanıcı dosyaları yalnız seçilen ve sabitlenen girdiler olarak iletilir. 03.01 uygulanırken o günkü kararlı Codex sürümleri arasından projeye uygun olanı seç, belgelenmiş şema ve desteklenen davranışları test ederek uyumluluk kararını, denenen binary sürümünü ve şema fixture’larını kaydet. Bugünden sabit bir minimum sürüm şartı yoktur. Çalışma anında sürüm bilgisi tanılama içindir; uyumluluk kararı gerçek initialize, gerekli yöntem/olay ve şema sözleşmesine dayanır. Paket kabulü seçilmiş sözleşmeyi yeniden doğrular; ilk kez sürüm seçmez. Desteklenmeyen şema fail-closed davranır, sessiz downgrade veya özel arayüz denemez.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Mac'te gerçek CLI kurulumlu ve hatalı durumlar denenir; kullanıcı doğru ChatGPT oturumuna ulaşabilir ve görsel aracının durumunu anlayabilir. Finder veya Dock'tan açıldığında gerekirse CLI konumu seçilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation/providers` (Codex durum tanılama) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada çekirdekle gidiş-dönüş ve işçinin yeniden başlatılması.
- Manuel kanıt: ticket’larda gerçek sistemde yapılması istenen denemeler. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Native bağımlılık, Electron, paketleme veya süreç köprüsü değiştiğinde `ci.yml / package-smoke` çalışır. Yayın öncesinde zorunludur.
- Önceki altyapı: test altyapısı 03.04 iskeletiyle ilk kez kurulur.

## Out of Scope

- API anahtarlı oturum kabul edilmez; ayrı hesap, kredi sistemi veya model sağlayıcı seçimi yoktur; AI kullanımı kullanıcının ChatGPT planındaki Codex limitlerinden ve varsa kredilerinden karşılanır.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Diagnose Installation, Version, and Session Issues](tickets/01-diagnose-installation-version-and-session-issues.md)
- [02 — Sign In with ChatGPT](tickets/02-sign-in-with-chatgpt.md)
- [03 — Verify Image Tool Availability](tickets/03-verify-image-tool-availability.md)
- [04 — Desktop Walking Skeleton](tickets/04-desktop-walking-skeleton.md)
