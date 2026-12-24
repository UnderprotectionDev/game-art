# 02 — Sign In with ChatGPT

**What to build:** Kullanıcı Terminal'de `codex login` ile kendi ChatGPT hesabına giriş yapar; bağlantı için yeni bir GameArtCraft hesabı veya API anahtarı istenmez.

**Blocked by:**

- [03.01 Diagnose Installation, Version, and Session Issues](01-diagnose-installation-version-and-session-issues.md) — paketlenmiş masaüstü uygulaması ve Codex tanılama sonucu.

**Status:** implemented — real-account `codex login` manual acceptance pending

- [ ] Oturum yoksa uygulama kopyalanabilir `codex login` komutunu gösterir. Kullanıcı komutu Terminal'de çalıştırıp ChatGPT hesabıyla giriş yapar ve Recheck açık oturumu gösterir. _Otomatik kanıt sahte sağlayıcıyladır: [codex-login.e2e.test.ts](../../../../../apps/desktop/tests/codex-login.e2e.test.ts). Ölçüt gerçek hesap kanıtını bekler._
- [x] Giriş sonrasında oturumun API anahtarıyla değil ChatGPT hesabıyla açık olduğu gösterilir; API anahtarlı oturumda kullanıcı ne yapacağını söyleyen mesaj görür.
- [ ] Gerçek Mac’te gerçek ChatGPT hesabıyla `codex login` ve Recheck denenir. Uygulama doğru hesabı gösterir. Sonuç ekran görüntüsü ve kısa notla kaydedilir.

[Phase Specification](../spec.md)


## Tek giriş yolu (24 Aralık 2026, [#174](https://github.com/UnderprotectionDev/game-art/issues/174))

- Giriş yalnız Terminal'deki `codex login` ile yapılır. [Ürün kararı](../../../../prd/decisions.md) ve [teknik sınır](../../../../tech-stack.md) günceldir.
- Uygulama içi tarayıcı girişi contract, worker, main, native ve core katmanlarından kaldırıldı. `LoginAccount*`, `CancelLoginAccount*` ve `AccountLoginCompletedNotification` şema fixture'ları da silindi.
- Aşağıdaki 5 ve 11 Aralık kayıtları kaldırılan akışın geçmişidir. Yeni akışın kabul kanıtı değildir.
- Gerçek hesapla `codex login` denenmedi. İki ölçüt bu yüzden açık kalır.

## Yerel uygulama ve doğrulama (5 Aralık 2026)

- 03.01'de seçilen Codex 0.174.0 stdio App-server sözleşmesi yeniden kullanıldı. [Seçilen binary'nin şema çıktıları](../../../../../crates/core/tests/fixtures/codex/) saklandı: `LoginAccountParams`, `LoginAccountResponse`, `AccountLoginCompletedNotification`, `CancelLoginAccountParams` ve `CancelLoginAccountResponse`. Yalnız `account/login/start` ile `type: chatgpt` gönderilir; aynı süreç login ID ile eşleşen tamamlanma bildirimini veya iptal yanıtını bekler. Başarılı bildirim ardından `account/read` ChatGPT hesap türünü doğrulamadan giriş tamamlanmış sayılmaz. API-key veya desteklenmeyen hesap başarı değildir. Sınırlı bekleme, hata ve iptal sonunda App-server kapatılır.
- **Sorumluluk:** Rust login yaşam döngüsü ve sağlayıcı transport'unun sahibi; napi-rs ince adaptör, oRPC/Zod yalnız `startLogin`, `loginStatus`, `cancelLogin` komutları ve durum enum'u. Login URL yalnız core → utility worker → Electron main sistem sınırında geçer; main yalnız HTTPS `auth.openai.com/oauth/authorize` adresini (kimlik bilgisi ve fragment olmadan) varsayılan tarayıcıya açar. Renderer'dan URL veya credential alınmaz; ayrı auth listener, API-key fallback veya token okuma/yazma yok. Ham URL, provider login ID ve hata içeriği loglanmaz. TanStack Query pending durumunu izler ve terminal durumda tanıyı yeniden sorgular; yeni Store veya bağımlılık yok. Görsel capability ve turn sonucu 03.03'ün sahibinde kalır.
- **Otomatik kanıt:** Rust geçici fake binary ile eşleşen tamamlanma, hesap türünün yeniden doğrulanması, yanlış hesap, farklı login ID, iptal, tek aktif giriş ve güvenilmeyen URL; TS/Rust ortak durum örnekleri; renderer testleri kullanıcı eylemi, tarayıcı bekleme, iptal, API-key yönlendirme ve yeniden tanıyı doğruladı. Paketlenmiş macOS arm64 Electron Playwright testi gerçek tarayıcı açmak yerine native shell sınırını taklit etti; geçersiz fragment'lı login URL main'de reddedildi, geçerli fake URL yalnız main'e ulaştı, kullanıcı dönüşünde ChatGPT oturum türü yeniden tanılandı. `bun run verify`, `bun run package:smoke`, `bun run test:packaged` başarılı.
- **Açık manuel kabul:** Gerçek ChatGPT hesabıyla gerçek tarayıcı girişini kullanıcı başlatıp tamamlamalı. Mevcut oturumu değiştirmemek için gerçek login/logout çalıştırılmadı; fake sağlayıcı ve shell ile yapılan paket testi bu kriterin yerine geçmez. Gerçek Mac akışı ve ekran görüntüsü bu yüzden açık.

- **Review düzeltmesi (5 Aralık 2026):** Giriş uygunluğu tek core kuralından türetilir; UI core sonucunu kullanır, login başlangıcı yeniden initialize/account kontrolü yapar. İmzasız macOS arm64 paketinde izole fake sağlayıcı ile giriş beklerken canlı alt süreç PID’si doğrulandı; iptal, utilityProcess SIGKILL ve uygulama kapatıldığında her birinin artık mevcut olmadığı sınandı. Yalnız test uygulamasının ölçümünden alınan worker PID’sine SIGKILL gönderildi; sağlayıcı için süreç taraması veya dış PID sonlandırması yapılmadı. İptalde Rust kendi child’ını sonlandırıp reap eder; worker çöküşü/uygulama kapanışında EOF’a uyan fake sağlayıcı çıkar. Gerçek Codex’in veya EOF’a uymayan/ayrılmış alt süreçlerin davranışı, çöküşte terminal log ve 05 iş kurtarma garantileri doğrulanmadı. Gerçek hesapla manuel tarayıcı girişi ve ekran görüntüsü hâlâ açık.

- **Code review düzeltmesi (5 Aralık 2026):** Main tarayıcıyı açamadığında worker girişi iptal eder ve `startLogin` sözleşmedeki `BROWSER_UNAVAILABLE` oRPC hata koduyla döner; router testi kodu doğrular. İlk kabul kutusu gerçek tarayıcı kanıtı olmadığı için yeniden açıldı.


## Paper 02 entegrasyonu (11 Aralık 2026)

- No session, browser pending, API-key/wrong account ve expired/cancelled varyantları aynı sayfadadır. Native Codex sign-in ve Stop waiting mevcut login komutlarını çağırır; browser açma tamamlanmadan pending aşaması başarılı oturum sayılmaz. Yüzeyden ayrılıp dönme login yaşam döngüsünü kesmez; terminal durumda tanı yenilenir.
- Paketlenmiş Electron fake provider/shell sınırında kullanıcı başlatması, URL kısıtı, iptal, yeniden tanı, worker çöküşü ve kapanış doğrulandı; gerçek ChatGPT hesabının oturumuna dokunulmadı. Gerçek tarayıcı girişine bağlı kabul kutuları açık kalır.
