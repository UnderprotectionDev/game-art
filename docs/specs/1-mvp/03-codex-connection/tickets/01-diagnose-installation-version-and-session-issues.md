# 01 — Diagnose Installation, Version, and Session Issues

**What to build:** Mac'te kurulu CLI'nin sürümü ve erişilebilir konumu tanılanır; Finder'dan açılışta bulunmayan kurulum için kullanıcı yol seçebilir.

**Blocked by:**

- [03.04 Desktop Walking Skeleton](04-desktop-walking-skeleton.md) — masaüstü iskeleti: Electron, işçi süreci, napi-rs çekirdeği ve oRPC gidiş-dönüşü.

**Status:** implemented — Dock manual acceptance pending

- [x] Kurulu değil, uyumsuz sürüm/protokol, API anahtarlı oturum ve süresi dolmuş giriş durumlarının her biri uygulanabilir mesajla ayrılır.
- [ ] Gerçek Mac’te Finder ve Dock açılışında CLI konumu bulunabilir veya seçilebilir.
- [x] App-server başlatma/initialize hatası ile eksik binary, uyumsuz sürüm/protokol ve oturum türü ayrı durumlar olarak gösterilir.
- [x] Beklenmeyen veya desteklenmeyen protokol sürümü, başarısız initialize ve kapanan alt süreçte üretim gönderilmez; kullanıcı uygulanabilir yönlendirme görür.
- [x] Sahte anahtar ortam değişkeniyle başlatılan testte alt süreç API anahtarıyla oturum açmaz; auth verisi iş günlüğüne yazılmaz.
- [x] Uygulama sırasında güncel kararlı binary ve belgelenmiş protokol seçilir, seçimin gerekçesi ve kullanılan şema fixture’ları saklanır; desteklenen ve uyumsuz protokol testleri aynı güncel sözleşmeye göre yapılır. Sabit tarihi sürüm eşiği yoktur. Paket kabulüne karar ertelenmez.


## Yerel uygulama ve sözleşme kararı (5 Aralık 2026)

- **Seçilen kararlı sözleşme: Codex CLI 0.174.0.** [Resmî rust-v0.174.0 release](https://github.com/openai/codex/releases/tag/rust-v0.174.0) ve npm registry `@openai/codex` latest etiketi 0.174.0 üzerinde eşleşti. Resmî macOS arm64 paketi geçici konuma açıldı; gerçek kurulu 0.172.0 da aynı davranış sözleşmesiyle sınandı. Tarihsel minimum sürüm veya salt sürüm karşılaştırması yok. İki gerçek binary'de `--version`, stdio initialize/initialized, `account/read` (`refreshToken: false`) ve `modelProvider/capabilities/read` başarılı; yalnız ChatGPT hesap türü tanılandı. Giriş başlatılmadı, token/anahtar okunmadı, üretim turn'ü açılmadı.
- [App-server dokümanı](https://learn.chatgpt.com/docs/app-server) ve seçilen binary'nin `codex app-server generate-json-schema --out <dir>` çıktısından, kullanılan [şema fixture'ları](../../../../../crates/core/tests/fixtures/codex/) saklandı. Initialize yanıtında ayrı bir protokol sürüm alanı yoktur. Uyumluluk; yanıt kimliği, bilinen şema, gerekli yöntemlerin başarısı ve alt süreç durumuna dayanır. Bilinmeyen sürüm zarfı, yanlış alan türü, yöntem yokluğu ve initialize reddi fail-closed test edilir. 0.174.0'ın [account/read kaynak kodu](https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/app-server/src/request_processors/account_processor/workspace_routing.rs) ve [refresh reddi mesajları](https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/login/src/auth/manager.rs) süresi dolmuş/reddedilmiş oturumu, genel ağ/hesap hatasından ayırmada kullanılır; ham hata metni UI'a veya loglara geçmez.
- **Sorumluluk ve seam:** Rust `generation::providers::codex::diagnose` kurulum, proses ve protokolün sahibi; aynı modüldeki `AppServer` stdio taşıması 03.02 (login lifecycle) ve 03.03 (capability sonucu) tarafından genişletilecek, ikinci bir süreç adaptörü açılmayacak. `diagnose` bir anlık tanıdır, üretim izni değildir. 03.03 gerçek capability/turn doğrulaması ayrı. `codex.diagnose` oRPC komutu kullanıcı tarafından seçilmemiş herhangi bir çalıştırılabilir yol almaz; native Finder seçicisi yalnız Main'in güvenilir IPC handler'ı ile worker'a yol iletir. Tanı arayüzü AI Connection 02.1 sınırında, mevcut İngilizce kontrol etiketleri ve ortak Button ile; yeni bağımlılık veya dağıtım yok (native JSON serileştirmesi zaten seçili serde_json sürümünü kullanır).
- **Otomatik kanıt:** Rust entegrasyon testleri temp binary ile başarılı/bozuk protokol, eksik/başlatılamayan/kapanan binary, hesap türleri, expiry, sahte API key/base URL ortamı ve yalnız operasyonel log metadata'sını kapsar. [Ortak taşıma örnekleri](../../../../../packages/contracts/tests/fixtures/codex-diagnostics.json) TS ve Rust doğrulamasında kullanılır. Henüz iş günlüğü yoktur, tanı hesap içeriği yazmaz; log testi sahte e-posta ve stderr credential içeriğinin dışarı çıkmadığını sınar. React Testing Library kullanıcı mesajlarını ve yeniden kontrolü; Playwright imzasız macOS arm64 pakette gerçek worker/napi/oRPC turunu, sahte CLI seçimini (native dialog sınırı mock), klavye aksiyonunu, Axe ve worker recovery'yi sınar.
- **Manuel kabul (5 Aralık 2026, `52e0378`):** Yerel imzasız macOS arm64 `.app` Finder içindeki gerçek uygulama öğesinden açıldı. AI Connection ekranında kurulu Codex 0.172.0 konumu ve sürümü ile `ChatGPT session detected. Image tool availability is not verified.` görüldü; native seçim gerekmedi. Dock erişimi iki kez `timeoutReached` verdi. Dock başlatması henüz doğrulanmadığından ikinci kabul kutusu açık; paket smoke onun yerine sayılmaz. Ürün sahibi yerel geliştirme GO kararı doğrulandı; dağıtım izni bu ticket ile kurulmaz.

[Phase Specification](../spec.md)
