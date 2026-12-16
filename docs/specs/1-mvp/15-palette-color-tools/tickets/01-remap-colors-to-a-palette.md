# 01 — Remap Colors to a Palette

**What to build:** Kullanıcı seçili palete geçiş sonucunu önizler; işlem Source'u değiştirmeden aday üzerinde uygulanır.

**Blocked by:**

- [08.01 Save a Palette](../../08-palette-lock/tickets/01-save-a-palette.md) — projede kayıtlı palet.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** completed

- [x] Görselin renkleri seçili palete eşitlenir.
- [x] Saydam pikseller değişmez; eşitleme yereldir ve çevrimdışı çalışır.
- [x] Sonuç Source’u değiştirmeden yeni aday olarak gelir.

**Yerel doğrulama (11 Aralık 2026, macOS arm64):** İçe alınan Candidate ve Project içindeki kayıtlı Palette seçilir. Rust `editing::palette_remap`, mevcut Palette Lock piksel çekirdeğini (v1 en yakın kare RGB uzaklığı, eşitlikte kayıtlı palet sırası; mevcut işlem bütçesi ve RGBA8/16 alfa koruması) yeniden kullanır; Palette Lock seçimini değiştirmez. Preview mevcut Source ve eşlenmiş PNG'yi üretir, dosya yayınlamaz. Apply aynı girdiyi yeniden hesaplar, gösterilen sonuç SHA-256'sı uyuşmazsa `STALE_PREVIEW` döndürür ve yeni Candidate oluşturmaz. `storage/project_files` yeni sonuç PNG'si ve `paletteRemap` v1 yerel Generation Record'u atomik olarak yayınlar; kaynak kimliği, yolu, hash'i ve lineage korunur. Kayıt Palette snapshot'ı içerir; seed, AI Job, Asset veya Revision oluşturulmaz. Project lease'i ve mevcut iptal/PNG sınırları kullanılır. Reopen ve kayıtlı önizlemede tarif, soy, PNG hash'i ve palet üyeliği doğrulanır.

`editing.previewPaletteRemap`, `applyPaletteRemap`, `listPaletteRemapResults`, `paletteRemapPreview` ortak oRPC/Zod sözleşmesi, MessagePort ve napi-rs AsyncTask üzerinden Rust sahibine gider. Library içe alınmış Candidate'ın mevcut Palette & color aracında, Palette Lock'tan ayrı Remap to palette kontrolü bulunur. TanStack Form seçim taslağını; TanStack Query, seçime bağlı before/after önizlemeyi, işlem durumunu ve kalıcı sonuç sorgularını yönetir. Ortak ImageViewer ve mevcut onay yüzeyi kullanılır; güncel önizleme yokken veya eskimişse Apply yapılamaz. [Piksel ve arayüz sahipliği](../../../../tech-stack.md#editör-durum-ve-görüntü-işleme) · [Yerel kayıt sahipliği](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri).

Rust entegrasyon sınamasında mevcut RGBA fixture'ı yeniden decode edilerek seçili palet renkleri, kısmi alfa ve tam saydam pikselin gizli RGB'si dahil eşleme sonucu doğrulandı. Preview ve yanlış Project/Palette/hash girişleri yeni dosya yayınlamadı; Apply ayrı Candidate oluşturdu, sonuç byte'ları preview ile eşleşti ve Source PNG, Source kayıt dosyası, harici PNG aynen kaldı. Project kapatılıp yeniden açıldığında sonuç aynı kimlik, tarif ve RGBA ile okundu; Palette Lock listesi değişmedi. Aynı sözleşme örnekleri TS/Rust sınamalarında kullanıldı. Renderer RTL sınaması offline seçim, before/after hazır durumu, klavyeyle Apply, stale hatası sonrası yeniden önizleme ve kaydedilmiş sonuç gösterimini doğruladı.

`bun run verify` (202 Vitest, 25 report testi, Rust workspace testleri ve Clippy), `bun run knip` (yalnız mevcut yapılandırma önerileri), `bun run package:smoke` ve `bun run test:packaged palette-lock palette-remap` (2/2) geçti. Paketlenmiş Electron varsayılan gizli/non-activating test modunda çalıştı: yalnız native klasör/dosya seçicisi taklit edildi, Chromium Offline modunda kayıtlı palet yeniden açılarak seçildi, gerçek preview canvas 1:1 RGBA'sı kaydedilmiş PNG ile eşleşti, önizlemeden önce sonuç yoktu, Source ve kayıt değişmedi, sahte sağlayıcı çağrılmadı; reopen kurtarma ve Axe denetimi geçti. Canvas tam saydam RGB'yi göstermediğinden gizli RGB kanıtı Rust decode sınamasındadır. Fiziksel ağ kesintisi, imzalı dağıtım, hosted CI ve gerçek AI çağrısı yapılmadı. 15.02'nin renk varyantı/eşleme/malzeme-seed kapsamı bu ticket'a dahil değildir.

**Review düzeltmesi (11 Aralık 2026):** Remap sonuçları Generation Record v1 `createdAt` değerine göre yeni→eski, tarihsiz kayıtlar sonda olacak şekilde sıralanır. UUID yol sırasının tersi tarihlerle oluşturulmuş taşınabilir v1 fixture önce başarısız, ortak `newest_first` kullanımıyla başarılı oldu; yeniden açılışta tarihsiz kayıt kabul edildi. `pixel-regression` filtresine remap renderer testleri, `migrations` işine palette lock/remap ve color variant kayıt kurtarma testleri eklendi. Birleşik Rust palette lock/remap (7/7) ve color variant (4/4), macOS arm64 gizli paketlenmiş remap, color variant ve smoke (3 geçti, 1 dev-only atlandı), Knip ve workflow lint başarılı; hosted CI çalıştırılmadı.

**Tech Stack denetimi düzeltmesi (11 Aralık 2026):** Project Close ve yerel renk sonucunun görünürlük noktası tek kısa Project-owner kilidiyle sıralanır. Kapanış staging sırasında gerçekleşirse yayın yapılmaz, geçici dizin temizlenir; rename önce gerçekleşirse sonuç korunur. Gerçek staging regresyonu önce başarısız, düzeltmeden sonra geçti. Remap listeleme napi-rs AsyncTask içinde yalnız lease edinirken Projects mutex'ini tutar; kayıt taraması iptal işaretiyle mutex dışında yapılır. Queued listeleme Close sonrası `PROJECT_REQUIRED` döndürür, eski lease bırakılana kadar ikinci sahip engellenir. TanStack Query geçici preview'ı oturuma özgü anahtar ve `gcTime: 0` ile yönetir; RTL'de önceki bekleyen preview'dan çıkıp aynı palete yeniden dönüş sınandı. `bun run verify` (217 Vitest, 25 report, Rust fmt/Clippy/workspace), Knip, workflow lint ve yeni unsigned paketli Electron koşusu (21 geçti, 1 dev-only atlandı) başarılı. Palette Lock, project ownership, job cancellation ve offline remap regresyonları da geçti. Yeni bağımlılık, gerçek AI isteği veya hosted CI yok.

**Hazırlanmış Candidate:** Remap, önizleme ve kayıt için seçili adayın doğrulanmış PNG’sini işler. Sonuç seçili girdinin ölçüsünü, tarifin girdi kimliğini ve değişmez Source bağını taşır. Paketli test Grid → Remap → Eraser → Scale zincirini ve onaylı sonucun 1:1 açılmasını sınar.

[Phase Specification](../spec.md)
