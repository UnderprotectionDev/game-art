# 02 — Apply Palette Lock

**What to build:** Saydam olmayan renkler için kesin kısıt uygulanır; kaynak ve dönüşüm sonucu ayrıdır, saydamlık korunur.

**Blocked by:**

- [08.01 Save a Palette](01-save-a-palette.md) — projede kayıtlı palet.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** completed

- [x] Kilit açıkken saydam olmayan pikseller seçili paletle sınırlanır.
- [x] 16 renklik palet yeniden açılışta erişilir; kilit uygulanmış yerel PNG yeniden okunur ve saydam olmayan bütün renklerin seçili palette olduğu doğrulanır. Kilit kapalı örnek PNG’de palet dışı renkler korunur. HD üretimden teslime kadar aynı kontrol 20.01’de yapılır.

**Yerel doğrulama (9 Aralık 2026, macOS arm64):** Palette Lock, içe alınmış Candidate ve proje içinde kayıtlı Palette kimliğiyle çalışır; kilit kapalı giriş açıkça null palette kimliği taşır. Rust `editing` en yakın RGB rengini seçer (eşit uzaklıkta kayıtlı palet sırası); alfa ve alfa=0 piksellerin tüm RGBA değerleri korunur. `storage/project_files`, doğrulanmış iç Source'u değiştirmeden yeni `result.png` ve v1 `kind: local` Generation Record'u beraber atomik yayınlar. Kayıt aynı Source kimliği/yolu/hash'i, girdi Candidate soy ilişkisi, Palette snapshot'ı ve algoritma sürümünü içerir. Kodlanan PNG yeniden decode edilip hesaplanan RGBA ile karşılaştırılır; staging dosyası tekrar decode/hash doğrulamasından geçer. Kilit kapalı sonuç özgün PNG byte'larını taşır. Açık Project sahibi olmadan veya kayıtlı Palette/Candidate bulunmadan dönüşüm yapılamaz; renderer dosya yolu göndermez. [Piksel çekirdeği ve durum sahipliği](../../../../tech-stack.md#editör-durum-ve-görüntü-işleme) · [Yerel kayıt](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri).

Ortak TS/Rust sözleşmeleri `editing.applyPaletteLock`, `editing.listPaletteLockResults` ve `editing.paletteLockPreview` ile Zod/oRPC MessagePort → utility process → napi-rs AsyncTask → Rust yolunu kullanır. Renderer'da içe alınmış Candidate kartında Palette Lock, kayıtlı palet seçimi ve swatch'lar, kilit kapalı sonucu, gerçek before/after önizlemeleri ve kaydedilen sonuçlar sunulur. TanStack Form seçim taslağını, TanStack Query proje kapsamlı kalıcı kayıt okumalarını ve mutation durumunu yönetir; renderer renk dönüştürmez.

`palette_lock` Rust entegrasyon testleri (3/3, 16 adet 16-bit proptest örneği dahil) küçük sürümlü [PNG fixture](../../../../../crates/core/tests/fixtures/palette-lock.png) ile kaydedilen 16 renkli Ember 16'nın yeniden açılışta seçildiğini; kilitli gerçek PNG'de beklenen RGBA değerlerini, 127 kısmi alfa ve sıfır alfa altındaki özgün RGB'nin korunmasını; kilit kapalı sonuç, iç Source ve dış PNG byte eşitliğini doğruladı. 16-bit örneklerde her saydam olmayan RGB palete üye, alfa değişmez. Yanlış proje/palet, kayıt içeriği ve iki yerel sonucun yeniden açılışta önizlenmesi sınandı. Ortak sözleşme örnekleri ve RTL klavyeyle seçim, hata ve offline yeniden deneme geçti.

Unsigned paketlenmiş Electron senaryosunda native seçici taklit edildi. Chromium offline iken kayıtlı 16 renkli Palette yeniden açılıştan sonra seçildi; kilitleme klavyeyle uygulandı, kaydedilen gerçek PNG decode edildi ve görünür RGBA doğrulandı. Kilit kapatıldığında gerçek sonuç özgün PNG ile byte eşitti; Source ve önceki Generation Record değişmedi. Proje yeniden açıldığında üç kayıt ve iki sonuç önizlemesi kurtarıldı; Axe ihlali ve sağlayıcı çağrısı yoktu. Tam gizli RGB/16-bit doğrulaması canvas premultiplication nedeniyle Rust PNG decode testindedir.

`bun run verify` (106 Vitest, 25 report testi, Rust workspace/Clippy), `bun run package:smoke`, `bun run test:packaged` (12 geçti, 1 dev-only atlandı), `bun run knip` (mevcut yapılandırma önerileri), yerel migrations + pixel-regression komutu ve `bun run workflow:lint` geçti. Koşullu `ci.yml / pixel-regression` Linux/macOS işi eklendi, hosted CI/Windows/gerçek native dialog/dağıtım doğrulanmadı. Gerçek AI çağrısı yoktur. HD üretimden teslim dosyasına kadar kilit testi 20.01 ve PNG export 19 kapsamındadır; etkileşimli remap/Variant bu ticket'ta yoktur.

[Phase Specification](../spec.md)
