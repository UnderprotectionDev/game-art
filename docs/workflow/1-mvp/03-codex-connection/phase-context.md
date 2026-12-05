# Codex Bağlantısı ve Durum Kontrolü

Uygulama macOS’ta Codex kurulumunu, sürümünü, ChatGPT oturumunu ve görsel aracını denetler; her sorunlu durumda kullanıcıya uygulanabilir yönlendirme sunar. Ayrı GameArtCraft hesabı veya AI aboneliği yoktur.

AI erişim başlangıç koşulu [Ürün kararları](../../../prd/decisions.md) belgesindedir.

MVP’ye geçildiğinde ilk masaüstü akışı, kabul edilen Electron ile paketlenen React/TypeScript editörü, ayrı çalışan utilityProcess ve Rust çekirdeği sınırlarını kurar. Rust çekirdeği yerel stdio App-server sürecinin, JSON-RPC protokolünün ve ürün işlerinin sahibi kalır; SDK bağımlılığı veya ayrı ağ sunucusu gerekmez. Renderer sandbox/context isolation, izinli preload ve oRPC/Zod/MessagePort ürün komutları üzerinden yerel süreç iletişimi korunur. Bun/Cargo workspace, kilit dosyaları, onaylı bağımlılıklar ve sağlayıcıdan bağımsız iskelet [başlangıç envanterine](../../../tech-stack.md#başlangıç-kurulum-envanteri) göre hazırlanır. Ürün modülleri ilgili teslim diliminde oluşturulur.

## Alt Fazlar

### Kurulum, Sürüm ve Oturum Tanılama

Mac'te kurulu CLI'nin sürümü ve erişilebilir konumu tanılanır; Finder'dan açılışta bulunmayan kurulum için kullanıcı yol seçebilir.

Kurulu değil, uyumsuz sürüm/protokol, API anahtarlı oturum ve süresi dolmuş giriş durumlarının her biri uygulanabilir mesajla ayrılır.

### ChatGPT Hesabıyla Giriş

Giriş kullanıcı tarafından kendi ChatGPT hesabıyla başlatılır; bağlantı için yeni bir GameArtCraft hesabı veya API anahtarı istenmez.

Oturum yoksa kullanıcı tarayıcıdan ChatGPT hesabıyla Codex oturumu açar.

### Görsel Aracı Doğrulama

Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır. Sorgulanamıyorsa kullanıcı ilk üretimle doğrulanacağını görür. İlk işin sonucu bağlantı durumunu günceller.

## Uygulama kuralları

Rust sağlayıcı adaptörü, kurulu macOS Codex binary’sinden belgelenmiş yerel App-server stdio sürecini açar. JSON-RPC satırları istek kimliğiyle eşlenir, bildirimler ayrı işlenir; stderr ayrı boşaltılır; yalnız sınırlı tamponla byte sayısı ve kapanış durumu tutulur, ham içerik loglanmaz. İlk bağlantıda initialize/initialized, account/read (ChatGPT hesap türü) ve modelProvider/capabilities/read çalışır. Geçici capability RPC hatası başarılı hesap tanısını silmez; capability hatası ayrı gösterilir, tekrar kontrol istenir ve üretim hazır sayılmaz. Uyumsuz yöntem/şema/zarf ve kapanan süreç fail-closed kalır. Genel imageGeneration kabiliyeti turn içinde aracın mevcut olacağını garanti etmez; gerçek araç sonucu bağlantı durumunu günceller. Kurulum, desteklenmeyen sürüm/protokol, başlatma, oturumsuz/API-key, limit ve araç yokluğu ayrılır. Üyelik kullanım limitleri için belgelenmiş account/rateLimits/read ve account/rateLimits/updated kullanılır; 05 davranışın sahibidir. Metin turn’ü ile yapılandırılmış outputSchema kabiliyeti görsel araçtan bağımsızdır; MVP 2 font aşamasında geçerli şema ve gerçek sonuçla doğrulanır, native görsel kontrolü değildir. Finder başlatmasında kullanıcı binary yolunu seçebilir.

Kimlik doğrulama ve yenileme Codex'e bırakılır; anahtar/token okunmaz, dış erişime açık listener, özel endpoint, API-key fallback veya SDK bağımlılığı eklenmez. Sağlayıcıya gönderimde ChatGPT hesap türü doğrulanır, ayrı API-key/base URL ortam değişkenleri alt sürece taşınmaz. Kullanıcı dosyaları yalnız seçilen ve sabitlenen girdiler olarak iletilir. 03.01 uygulanırken o günkü kararlı Codex sürümleri arasından projeye uygun olanı seç, belgelenmiş şema ve desteklenen davranışları test ederek uyumluluk kararını, denenen binary sürümünü ve şema fixture’larını kaydet. Bugünden sabit bir minimum sürüm şartı yoktur. Çalışma anında sürüm bilgisi tanılama içindir; uyumluluk kararı gerçek initialize, gerekli yöntem/olay ve şema sözleşmesine dayanır. Paket kabulü seçilmiş sözleşmeyi yeniden doğrular; ilk kez sürüm seçmez. Desteklenmeyen şema fail-closed davranır, sessiz downgrade veya özel arayüz denemez.

## Tamamlanma Ölçütleri

- Mac'te gerçek CLI kurulumlu ve hatalı durumlar denenir; kullanıcı doğru ChatGPT oturumuna ulaşabilir ve görsel aracının durumunu anlayabilir. Finder veya Dock'tan açıldığında gerekirse CLI konumu seçilebilir.

## Kapsam Sınırları

- API anahtarlı oturum kabul edilmez; ayrı hesap, kredi sistemi veya model sağlayıcı seçimi yoktur; AI kullanımı kullanıcının ChatGPT planındaki Codex limitlerinden ve varsa kredilerinden karşılanır.
