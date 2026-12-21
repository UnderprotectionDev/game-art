# 02 · AI Connection

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [Durumlar](10-shared-dialogs-and-states.md). Yerel MVP geliştirmesi [AI kullanım izni](../../../references/ai-access-validation.md#kullanım-izni) bölümündeki 05.12.2026 GO kararına dayanır; dağıtım izni ayrı kalır.

**Paper → ürün entegrasyonu (11 Aralık 2026):** [02 · AI Connection](https://app.paper.design/file/01M8Y5TRVMCHXS585A2RP9V05N/p-1-0) dosyasındaki 10 adet 1440 × 900 durum artboard'u ve 3 bölüm başlığı incelendi. Tam sayfa çalışma yüzeyi ortak native titlebar ve statusbar içinde açılır; Back düğmesi dönülecek yüzeyi adıyla söyler; düğme ve Escape ile dönülür, açık proje ve çalışma yüzeyi durumu korunur. Tek Codex sağlayıcısı, 288 px sağlayıcı sidebar'ı, durum kartı, altı tanı satırı, iki kullanım penceresi, Runtime & account ve ortak 05.4 limit bildirimi aynı tasarım token'larıyla uygulanır.

- Paper'daki Antigravity satırı MVP ürün kapsamına ait değildir; ikinci sağlayıcı eklenmedi. Kullanıcının 11 Aralık 2026 düzeltme isteğiyle Codex aç/kapat anahtarı gerçek worker oturumu kapsamındaki AI kullanım kontrolüne bağlandı. Off yeni tanı, giriş ve AI işlerini engeller; kimlik doğrulamasını değiştirmez, başlanmış attempt'i iptal etmez, yerel proje çalışmasını etkilemez. On güncel tanı gerektirir; henüz gönderilmemiş sıralar "Failed" değil "Cancelled" olur ve kendiliğinden gönderilmez. Hesap giriş adımları Terminal'de login yerine mevcut Codex yönetimli native tarayıcı akışıyla çalışır; kurulum/güncelleme ve mevcut hesabı değiştirme komutları yalnız açık Copy eylemi ile kopyalanır, uygulama shell komutu çalıştırmaz.
- Örnek kimlik, plan, yol, sürüm, kota yüzdesi, zaman ve iş sonucu gerçek core snapshot'ından gelir. E-posta yalnız kullanıcı Show seçtiğinde gösterilir; olmadığında DS veri biçimindeki `—` kullanılır. Sorgulanamayan kota Unknown; reset bilinmiyorsa tarih yok. Sürüm uyumluluğu sürüm numarasından çıkarılmaz. App-server tanı süreci kısa ömürlü olduğundan "Protocol verified" denir; sürekli çalışan süreç varsayılmaz. Tanı aşaması telemetrisi yokken Checking belirsiz ilerleme olarak çizilir, uydurma adım/süre gösterilmez.
- Kabuğun, AI Connection'ın ve Generation Composer'ın durumları aynı Rust currentDiagnosis ve job usage gate bilgisini okur. Giriş beklerken, tanı yenilenirken, offline ve capability hatasında yeni AI gönderimi kapalı; açık yerel Project bağımsızdır. 05.4'ün kullanım limiti bildirimi AI Connection ve Jobs/Generate içinde aynı bileşendir ve açık Continue olmadan bekleyen işleri başlatmaz. AI Edit işlevinin kendisi 19.01 kapsamındadır.

**Görsel doğrulama:** [connection-surface Electron testi](../../../../apps/desktop/tests/connection-surface.e2e.test.ts) ile 1440 × 900 gerçek renderer ekran görüntüleri, [generation jobs testi](../../../../apps/desktop/tests/generation-jobs.e2e.test.ts) ile gerçek fixture PNG/turn kanıtı olan Connected ve araç yok durumu ile 700 px dar pencere varyantı alındı. Paper referanslarına karşı panel ölçüleri/boşlukları, Mitr ve Atkinson Mono, semantik renkler, ikonlar, sayaçlar ve satır hizaları gözden geçirildi. Uzun gerçek yollar ortadan kısaltılır, tam değer Runtime & account'ta seçilebilir. Arka plan test modunda native pencere kontrolleri ekran görüntüsüne dahil değildir. Örnek hesap/kota bilgisi yalnız izole test sağlayıcısının gerçek IPC yanıtıdır; üretim uygulamasında sabit fixture yoktur.

**Son kontrol:** Kilitli kurulum; bun run verify (227 Vitest, 25 rapor testi ve Rust workspace), package:smoke ve Knip başarılı. Paketlenmiş tüm senaryo koşusunda 21 geçti, 1 geliştirme-only atlandı, 1 pixel-grid testi süre aşımına uğradı; aynı son paket ile izole tekrar geçti. Geliştirme renderer origin testi ayrıca geçti. AI Connection/Jobs ilgili senaryoları paket koşusunda geçti. Gerçek login, Dock kabulü ve imzalı dağıtım denenmedi.

**02 düzeltmesi (11 Aralık 2026):** Account Show/Hide artık değer için ayrılan genişliği tüketmez; uzun e-posta görünür ve seçilebilir, dar yüzeyde Account kendi satırını kullanır. Yalnız Codex'in bildirdiği kota pencereleri gösterilir; hiç pencere okunamadığında Usage limits / Unknown kullanılır. Tek pencere döndüren planda ikinci boş kota satırı ve tekrar eden kota açıklaması yoktur. Codex switch ortak Paper Switch bileşenini kullanır.

**İlk iş doğrulaması (#134):** Geçerli ChatGPT oturumunda durum çubuğu ve AI Connection içindeki sağlayıcı satırı ile tanı kartı **Connected** gösterir. Görsel aracı henüz doğrulanmadığında Codex durum ipucu ile AI Connection tanı kartı aynı açıklamayı gösterir.

**Yüzey sınırı:** 02.1–02.3 aynı AI Connection tanı yüzeyidir; sign in, capability ve bağlantı/kota durumu bu yüzeyi genişletir. Tarayıcı girişi native Codex akışına aittir. Limit içeriği 05.4, gönderim kontrolü 04.3, ortak kabuk göstergesi 00.3 tarafından tanımlanır.

| Ekran | Ne çizilir |
| --- | --- |
| 02.1 · Connection diagnostics | CLI, protocol, process, ChatGPT session, image tool |
| 02.2 · Sign in & recover | Tarayıcı girişine geçiş, uygulanabilir hata yönlendirmesi |
| 02.3 · Capability & limits | Genel yetenek, gerçek turn doğrulaması, kullanım limiti |

## 02.1 · Connection diagnostics

**Artboard’lar**

- [x] `02.1 · Diagnostics · Checking · 1440`
- [x] `02.1 · Diagnostics · Connected · 1440`
- [x] `02.1 · Diagnostics · CLI missing or location not found · 1440`
- [x] `02.1 · Diagnostics · Protocol or process error · 1440`

### İçerik ve eylemler

Kabuğun AI Connection girişinden açılan tek tanı paneli/sayfası. Kontrol listesi: Codex binary konumu/sürümü, App-server process ve initialize/protocol uyumluluğu, ChatGPT oturum türü, genel image capability ve gözlenmiş turn sonucu, ağ/limit. Recheck; Choose Codex executable (Finder/Dock açılışında bulunamıyorsa native dosya konumu). Sürüm bilgisi tanılama, uyumluluk test edilmiş sözleşmeden; sabit tarihli minimum eşik çizilmez.

| Tanı sonucu | Kullanıcıya eylem |
| --- | --- |
| CLI yok / konum bulunamadı | Codex kurulum yönlendirmesi veya kurulu binary'yi seç / Recheck |
| Sürüm/protokol uyumsuz | Uyumlu sürüm/kurulum yönlendirmesi, Recheck; gönderim yok |
| Başlatma/initialize hatası | Tanı detayı ve Recheck; binary eksikliğiyle aynı mesaj değil |
| Alt süreç kapandı | Yeniden bağlantı / Recheck, çalışan işlerin gerçek durumu 05'ten; otomatik yeni üretim yok |
| Offline | Ağ geri geldiğinde Recheck; yerel proje kullanılabilir |
| Yerel worker hatası | 10.4 recovery; Codex oturum hatası değil |

### Durumlar

- Kontrol ediliyor, doğrulandı, CLI yok, protocol/initialize/process hata; yukarıdaki tanı satırları.

**İlgili ticket’lar:** [03.01](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md)

## 02.2 · Sign in & recover

**Artboard’lar**

- [x] `02.2 · Sign in · No session · 1440`
- [x] `02.2 · Sign in · Browser pending · 1440`
- [x] `02.2 · Sign in · Wrong account type · 1440`
- [x] `02.2 · Sign in · Expired or cancelled · 1440`

### İçerik ve eylemler

Uygulama içi giriş düğmesi yok: Terminal'de kopyalanabilir `codex login` komutu (başsız/SSH için `codex login --device-auth` notu) → uygulamaya dönüş/Recheck → ChatGPT hesap türü doğrulanır. Kullanıcı yerel işini sürdürebilir. API anahtarlı oturumda Codex'te doğru hesapla yeniden giriş yönlendirmesi; süresi dolmuşsa tekrar giriş. Giriş başlatılmışken "signed in" denmez. GameArtCraft hesabı, API key alanı, token gösterimi, özel auth ekranı, otomatik ücretli alternatif yok.

### Durumlar

- No session, browser pending, yanlış hesap türü, expired/cancelled; giriş başarı iddiası Recheck sonucuna bağlı.

**İlgili ticket’lar:** [03.01](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md) · [03.02](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/02-sign-in-with-chatgpt.md)

## 02.3 · Capability & limits

**Artboard’lar**

- [x] `02.3 · Capability · First generation verification required · 1440`
- [x] `02.3 · Capability · Image tool unavailable · 1440`

### İçerik ve eylemler

Limit durumu [05.4](05-jobs-and-candidate-review.md#054--limit-ve-kurtarma)'te çizilir; tanı panelinde aynı component instance'ı gösterilir.

| Image tool bilgisi | Görünen AI eylemi |
| --- | --- |
| Henüz kontrol ediliyor | Bekle; hazır değil |
| Genel capability var, turn doğrulaması yok / sorgulanamıyor | İlk üretimle doğrulanacak; uyarıyla izinli ilk iş |
| Gerçek araç sonucu gözlendi | Kullanılabilir, her turn garantisi değil |
| Araç yok veya turn içinde devre dışı | Generate / AI Edit engelli; Recheck ve açıklama |
| Genel capability true ama turn içinde araç yok | İşte PNG yok, doğru başarısız durum; bağlantı görünümü güncellenir |

Diğer turn hataları (ör. geçici hata, limit, belirsiz istek) tek başına araç yokluğu değildir; gerçek gözleme göre ayrı tutulur. Desteklenen kontrollerin listesi [04.3](04-generation-composer.md#043--capabilities-ve-gönderim-durumları). Kota blok durumu ve varsa gerçek reset zamanı [05.4](05-jobs-and-candidate-review.md#054--limit-ve-kurtarma) ile aynı component. Reset bilinmiyorsa tarih yok; kota sorgusu başarısızsa "unknown", doldu demek değil. Bağlantı düzelince yeni işler kendi kendine başlamaz. Yerel proje kullanılabilirliği [00.3](00-shared-shell.md#003--independent-availability) ile ayrı.

### Durumlar

- Genel capability, ilk iş doğrulaması, araç yok, tool doğrulandı; limit görünümü 05.4 instance’ı.

**İlgili ticket’lar:** [03.01](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md) · [03.03](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/03-verify-image-tool-availability.md) · [05.01](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) · [05.04](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/04-stop-submissions-at-the-usage-limit.md) · [06.01](../../../specs/mvp-01-single-image-production/06-generation/tickets/01-list-supported-generation-controls.md) · [21.02](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/02-identify-ai-operations-that-require-a-connection.md)

**Spec:** [03-codex-connection](../../../specs/mvp-01-single-image-production/03-codex-connection/spec.md) · [05-generation-jobs](../../../specs/mvp-01-single-image-production/05-generation-jobs/spec.md) · [06-generation](../../../specs/mvp-01-single-image-production/06-generation/spec.md) · [21-offline](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).
