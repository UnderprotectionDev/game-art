# 01 — List Supported Generation Controls

**What to build:** App-server sağlayıcı kabiliyetleri ve oturumda doğrulanabilen yetenekler sunulur; desteklenmeyen kontrol kullanılabilir gibi gösterilmez.

**Blocked by:**

- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** implemented — verified in the Paper 04 composer

- [x] Oturumda desteklenen üretim seçenekleri mevcut App-server destek matrisi ve oturum denetimine dayanarak listelenir.
- [x] App-server’da desteklenmeyen veya belirsiz kalan kontroller seçilebilir gösterilmez.
- [x] Hedef ölçü sağlayıcının çıktı çözünürlüğünden bağımsız seçilir; 32×32 hedef doğrudan üretilmez, adaydan yerel olarak hazırlanır.
- [x] Yetenek listesinde native kalite/size/mask/partial/seed kapalı; yerel Target Size, alfa ve referans seçenekleri ayrı görünür.

## Yerel uygulama ve doğrulama (7 Aralık 2026)

- Generation Composer, mevcut `codex.currentDiagnosis` oRPC sorgusunu kullanır; sağlayıcının belgelenmiş destek matrisi, oturumdaki genel capability ve turn kanıtı ayrı gösterilir. Belirsiz/başarısız sorgu, desteklenmeyen capability ve araç yokluğu gönderimi kapatır. Genel capability true + araç bilinmiyor durumunda ilk üretimin aracı doğrulayacağı belirtilir; doğrulanan araç her turn için garanti değildir. Rust `Connection::provider` gerçek gönderim uygunluğunun sahibi olmaya devam eder; yeni kalıcı/state kopyası veya sağlayıcı çağrısı yoktur.
- Üretim seçenekleri bilgisi `features/generation/ui/components/generation-capabilities.tsx` içindedir; native quality, exact source size (auto), mask, partial images ve AI seed seçilemez. Tek referans/tam görsel edit ve saydamlık isteği sağlayıcı yeteneği olarak açıklanır, aktif form kontrolü gibi sunulmaz. Target Size, grid/scaling, Palette Lock ve alfa hazırlığı ayrı yerel işlemlerdir. Ortak TS/Rust `StartJob` sözleşme örneği her desteklenmeyen native alanı reddeder.
- 06.02/06.03 form genişletme seam'i `features/generation/ui/forms/generate-form.tsx` (TanStack Form, `startJobInputSchema`, `jobs.start`); mevcut Job/Slot/Attempt journal ve retry davranışı korunur. 06.02 kalıcı art type, Target Size, grid ve diğer üretim girdilerini gerçek sözleşme/kayıt ile bağlamalı; request ID tekrar kullanımında tüm yeni girdileri karşılaştırmalı. 06.03 tek onaylı Revision referansını eklediğinde yetenek listesindeki form uygunluğu açıklamasını güncellemeli. 32 × 32 seçimi sağlayıcı kaynak çözünürlüğü değil yerel hedef olmalı; seçim, sonuç kaydı ve gerçek yerel hazırlık henüz doğrulanmadı.
- RTL ve sahte App-server ile paketlenmiş Electron testleri oturumun ilk turn öncesi, doğrulanmış, araç yok ve bilinmeyen durumlarının görünümünü ve gönderim engelini sınar. Gerçek oturum/üretim çağrısı veya dağıtım yapılmadı. Birinci kabul kutusu 06.02 gerçek oturum kabulünü, üçüncü kutu 06.02 hedef girdisi/kaydı ve 12. faz yerel hazırlık kabulünü bekler.

- Doğrulama: kilitli Bun kurulumu, `bun run verify` (Vitest, rapor testleri, Rust workspace; gerçek-provider testleri ignored), `bun run package:smoke`, `bun run test:packaged` (9 geçti, 1 dev-only atlandı), `bun run test:electron` (10/10) ve `bun run knip` geçti. Hosted CI, imzalı dağıtım ve gerçek sağlayıcı kabulü yapılmadı.

## Entegrasyon kabulü (7 Aralık 2026)

- 06.02 gerçek Codex 0.172.0 oturumunda dört bağımsız Candidate üretildi; 32×32 yerel hedefe karşı 1312×1199 (üç Source) ve 1536×1024 (bir Source) çıktı. Gerçek Source ve Target Size ayrı kaydedildi; native alanlar gönderilmedi. Son paket (`0d40b90`, macOS arm64) gerçek sağlayıcıyla ilk iş öncesi/sonrası capability durumunun bağlantı ve Generation Composer üzerinde değiştiğini doğruladı.
- Üçüncü kutu kısmen sınandı: hedef seçimi ve ayrımı doğrulandı, ancak Target Size'a fiili grid/yerel hazırlama 10/12. faz kapsamındadır. Burada erken uygulanmadı veya geçmiş sayılmadı.

## Paper 04 doğrulaması (12 Aralık 2026)

- 1440 × 900 paketli Electron koşusunda gerçek renderer/IPC/Rust hattı, sahte App-server'ın 512 × 512 Source PNG'si için seçilen 32 × 32 Target Size'ı ayrı kaydetti ve yerel hazırlanmış önizlemeyi gösterdi. Jobs inceleme testi Candidate'ı hedef ölçüde hazırlayıp onay akışını sınadı.
- `Before you spend`, işin girdileri, yerel hazırlık ve kullanılamayan native kontrolleri gösterir. İlk turn doğrulaması gerçek Job durumundan okunur. Araç yokken gönderim kapalıdır.
- AI Edit ve HD hedef ölçüsünde yeni PNG hazırlama kabulü 19.01 ve 20.01'de açık kalır.

[Phase Specification](../spec.md)
