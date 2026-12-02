# 01 — Diagnose Installation, Version, and Session Issues

**What to build:** Mac'te kurulu CLI'nin sürümü ve erişilebilir konumu tanılanır; Finder'dan açılışta bulunmayan kurulum için kullanıcı yol seçebilir.

**Blocked by:**

- [03.04 Desktop Walking Skeleton](04-desktop-walking-skeleton.md) — masaüstü iskeleti: Electron, işçi süreci, napi-rs çekirdeği ve oRPC gidiş-dönüşü.

**Status:** ready-for-agent

- [ ] Kurulu değil, uyumsuz sürüm/protokol, API anahtarlı oturum ve süresi dolmuş giriş durumlarının her biri uygulanabilir mesajla ayrılır.
- [ ] Gerçek Mac’te Finder ve Dock açılışında CLI konumu bulunabilir veya seçilebilir.
- [ ] App-server başlatma/initialize hatası ile eksik binary, uyumsuz sürüm/protokol ve oturum türü ayrı durumlar olarak gösterilir.
- [ ] Beklenmeyen veya desteklenmeyen protokol sürümü, başarısız initialize ve kapanan alt süreçte üretim gönderilmez; kullanıcı uygulanabilir yönlendirme görür.
- [ ] Sahte anahtar ortam değişkeniyle başlatılan testte alt süreç API anahtarıyla oturum açmaz; auth verisi iş günlüğüne yazılmaz.
- [ ] Uygulama sırasında güncel kararlı binary ve belgelenmiş protokol seçilir, seçimin gerekçesi ve kullanılan şema fixture’ları saklanır; desteklenen ve uyumsuz protokol testleri aynı güncel sözleşmeye göre yapılır. Sabit tarihi sürüm eşiği yoktur. Paket kabulüne karar ertelenmez.

[Phase Specification](../spec.md)
