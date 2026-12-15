# 03 — Verify Image Tool Availability

**What to build:** Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

**Blocked by:**

- [03.01 Diagnose Installation, Version, and Session Issues](01-diagnose-installation-version-and-session-issues.md) — paketlenmiş masaüstü uygulaması ve Codex tanılama sonucu.

**Status:** completed — real provider acceptance in 06.02

- [x] Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır; araç yoksa üretim kullanılabilir gösterilmez.
- [x] Sorgulanamıyorsa ekran "hazır" demez; kullanıcı aracın ilk üretimle doğrulanacağını görür. İlk işin sonucunun bağlantı durumunu güncellemesi 05.01’de sınanır.
- [x] Genel capability true iken araç turn içinde devre dışı kalırsa ilk iş başarısız, bağlantı durumu doğru ve PNG yok olarak gösterilir.

## Yerel uygulama ve doğrulama (5 Aralık 2026)

- 03.01’de seçilen 0.174.0 sözleşmesinin `modelProvider/capabilities/read` yanıtındaki zorunlu `imageGeneration` boolean alanı genel sağlayıcı kabiliyetidir; turn içindeki aracı önceden doğrulamaz. `false` → araç kullanılamaz, `true` → ilk üretimle doğrulama gerekir. Eksik/uyumsuz şema aynı protokol hatası olarak fail-closed kalır. Tanı gerçek üretim çağrısı yapmaz.
- Rust `Diagnosis` genel kabiliyeti (`Option<bool>`) ve gözlenmiş araç durumunu (`Unknown`, `Unavailable`, `Verified`) ayrı taşır. 05.01, aynı oturum ve Generation Attempt ile eşleştirdiği doğrulanmış görsel çıktısı veya kesin araç yokluğu sonucunu `Diagnosis::observe_image_tool_turn` seam’ine iletip güncel tanıyı yayımlar. Limit, iptal, geçici hata veya tek başına eksik PNG araç yokluğu sayılmaz; araç kanıtı ilk işin terminal başarısından ayrıdır. Yeni tanı eski oturumun turn kanıtını taşımaz. Henüz iş yürütücüsü, çıktı saklama veya gerçek turn bağlantısı yoktur.
- AI Connection genel capability ve araç bilgilerini ayrı gösterir; geçerli ChatGPT oturumu olmadan ilk üretim doğrulaması önerilmez. Sahte CLI ile Rust tanı/turn kanıtı testleri, ortak TS/Rust JSON sözleşmesi ve renderer testleri geçer. İmzasız macOS arm64 paketinde Playwright gerçek worker/napi/oRPC yoluyla genel kabiliyet true → ilk üretim uyarısı, yeniden kontrolde false → araç yok davranışını ve mevcut worker recovery senaryosunu doğruladı.
- Üçüncü kabul maddesi açık: 05.01, genel capability true iken sağlayıcının araç yokluğu sonucu ile iş başarısızlığını, PNG’nin oluşmamasını ve bağlantı ekranı güncellemesini uçtan uca birlikte sınayacak. Gerçek sağlayıcı için 06.02 kabulü ayrıdır; bu teslimde gerçek üretim yapılmadı.

- **Review düzeltmesi (5 Aralık 2026):** Genel capability sorgusundaki geçici hata başarılı hesap tanısını geçersiz kılmaz; `capabilityCheckFailed` ve bilinmeyen capability ile tekrar kontrol istenir. ChatGPT oturumu olsa bile bu durumda ilk üretim önerilmez. Geçersiz şema/sözleşme fail-closed kalır. Rust, ortak taşıma fixture’ları, RTL ve paketlenmiş macOS arm64 sahte sağlayıcı testleri geçti. 05.01 job/PNG/bağlantı durumu uçtan uca kabulü açık kalır.

- **05.01 yerel kabul (5 Aralık 2026):** Rust sahte App-server ile capability true, ilk turn'de açık araç yokluğu terminal hatası, iş Failed, Candidate yok ve aynı tanının Unavailable'a geçişi birlikte sınandı. Paketlenmiş macOS arm64 Electron'da gerçek utility process/napi/oRPC yolu; önce doğrulanmış PNG/turn bekleniyor iken araç Verified, ardından Recheck ile yeni tanının ilk turn'ünde açık araç hatası → 0 PNG, Failed slot, AI Connection Unavailable ve yeni Generate eylemi kapalı. Genel hata/bozuk PNG tek başına araç yokluğu değildir. Gerçek sağlayıcı çağrısı yapılmadı; gerçek hata sözleşmesi ve erişim kabulü 06.02'de açık kalır.

## Paper 02 entegrasyonu (11 Aralık 2026)

- İlk generation ile doğrulama, genel capability false, gözlenen turn'de araç yok ve doğrulanmış araç sonuçları aynı provider kartı, tanı tablosu, shell statusbar ve Generation Composer state'ine yansır. Gözlenen araç zamanı yalnız korelasyonlu core turn kanıtından gelir.
- Paketlenmiş Electron sahte sağlayıcı ile capability true → ilk iş, doğrulanmış PNG/turn → Connected, capability false ve gerçek fixture turn araç hatası → engel, 0 PNG ve disabled Generate doğrulandı. Gerçek sağlayıcıya yeni üretim isteği gönderilmedi.

[Phase Specification](../spec.md)
