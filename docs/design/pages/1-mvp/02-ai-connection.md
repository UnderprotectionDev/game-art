# 02 · AI Connection

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [Durumlar](10-shared-dialogs-and-states.md). Ürün bağlantısı, [AI kullanım izni](../../../references/ai-access-validation.md#kullanım-izni) doğrulandığında uygulanabilir; bu sayfa Paper'da varsayımsal izinli ürün durumlarını çizer.

**Yüzey sınırı:** 02.1–02.3 aynı AI Connection tanı yüzeyidir; sign in, capability ve bağlantı/kota durumu bu yüzeyi genişletir. Tarayıcı girişi native Codex akışına aittir. Limit içeriği 05.4, gönderim kontrolü 04.3, ortak kabuk göstergesi 00.3 tarafından tanımlanır.

| Ekran | Ne çizilir |
| --- | --- |
| 02.1 · Connection diagnostics | CLI, protocol, process, ChatGPT session, image tool |
| 02.2 · Sign in & recover | Tarayıcı girişine geçiş, uygulanabilir hata yönlendirmesi |
| 02.3 · Capability & limits | Genel yetenek, gerçek turn doğrulaması, kullanım limiti |

## 02.1 · Connection diagnostics

**Artboard’lar**

- [ ] `02.1 · Diagnostics · Checking · 1440`
- [ ] `02.1 · Diagnostics · Connected · 1440`
- [ ] `02.1 · Diagnostics · CLI missing or location not found · 1440`
- [ ] `02.1 · Diagnostics · Protocol or process error · 1440`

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

**İlgili ticket’lar:** [03.01](../../../specs/1-mvp/03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md)

## 02.2 · Sign in & recover

**Artboard’lar**

- [ ] `02.2 · Sign in · No session · 1440`
- [ ] `02.2 · Sign in · Browser pending · 1440`
- [ ] `02.2 · Sign in · Wrong account type · 1440`
- [ ] `02.2 · Sign in · Expired or cancelled · 1440`

### İçerik ve eylemler

Sign in with ChatGPT → Codex yönetimli tarayıcı girişi → uygulamaya dönüş/Recheck → ChatGPT hesap türü doğrulanır. Kullanıcı iptal edebilir, yerel işini sürdürebilir. API anahtarlı oturumda Codex'te doğru hesapla yeniden giriş yönlendirmesi; süresi dolmuşsa tekrar giriş. Giriş başlatılmışken "signed in" denmez. GameArtCraft hesabı, API key alanı, token gösterimi, özel auth ekranı, otomatik ücretli alternatif yok.

### Durumlar

- No session, browser pending, yanlış hesap türü, expired/cancelled; giriş başarı iddiası Recheck sonucuna bağlı.

**İlgili ticket’lar:** [03.01](../../../specs/1-mvp/03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md) · [03.02](../../../specs/1-mvp/03-codex-connection/tickets/02-sign-in-with-chatgpt.md)

## 02.3 · Capability & limits

**Artboard’lar**

- [ ] `02.3 · Capability · First generation verification required · 1440`
- [ ] `02.3 · Capability · Image tool unavailable · 1440`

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

**İlgili ticket’lar:** [03.01](../../../specs/1-mvp/03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md) · [03.03](../../../specs/1-mvp/03-codex-connection/tickets/03-verify-image-tool-availability.md) · [05.01](../../../specs/1-mvp/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) · [05.04](../../../specs/1-mvp/05-generation-jobs/tickets/04-stop-submissions-at-the-usage-limit.md) · [06.01](../../../specs/1-mvp/06-generation/tickets/01-list-supported-generation-controls.md) · [21.02](../../../specs/1-mvp/21-offline-local-work/tickets/02-identify-ai-operations-that-require-a-connection.md)

**Spec:** [03-codex-connection](../../../specs/1-mvp/03-codex-connection/spec.md) · [05-generation-jobs](../../../specs/1-mvp/05-generation-jobs/spec.md) · [06-generation](../../../specs/1-mvp/06-generation/spec.md) · [21-offline](../../../specs/1-mvp/21-offline-local-work/spec.md).
