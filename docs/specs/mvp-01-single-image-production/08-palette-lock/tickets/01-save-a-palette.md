# 01 — Save a Palette

**What to build:** Örneğin 16 renkten oluşan küme kayıtlı Palette olur ve sonraki çalışmalar için seçilebilir.

**Blocked by:**

- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** completed

- [x] Seçilen renk kümesi projede saklanır.
- [x] 16 renklik palet adıyla kaydedilir ve proje yeniden açıldığında aynı renklerle seçilebilir.

**Yerel doğrulama (9 Aralık 2026, macOS arm64):** Rust `styles`, açık Project kimliğiyle Palette adını ve benzersiz RGB renklerini doğrular; `storage/project_files` değişmez UUID kimliğini ve renk sırasını `palettes/<id>.json` içinde `schemaVersion: 1` olarak atomik yayınlar. Manifest, özgün PNG'ler ve mevcut kayıtlar değiştirilmez; katalog veya AI bağlantısı gerekmez. `styles.savePalette` / `styles.listPalettes` ortak oRPC/Zod sözleşmesi, utility process ve napi-rs AsyncTask üzerinden aynı Rust sahibini kullanır. Renderer TanStack Form ile taslağı, TanStack Query ile kalıcı listeden okumayı yönetir; Paylaşılan UI bileşenleriyle ad, hex giriş, swatch, renk sayısı, kayıt ve yeniden seçim sunulur. Palette seçimi tek başına Palette Lock uygulamaz. [Kalıcılık sınırı](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri) · [Arayüz sınırı](../../../../tech-stack.md#editör-durum-ve-görüntü-işleme).

Rust entegrasyon sınamaları (4) 16 renk, ad ve kimliğin taşınmış proje yeniden açıldığında aynı olmasını, yanlış/kapalı proje kapsamını, geçersiz ve yinelenen renklerin reddini, yazma/okuma engelinde mevcut dosyanın korunmasını ve tekrar denemeyi doğruladı. Ortak TS/Rust örnekleri girdi, çıktı ve hata kodlarını; renderer testleri offline klavye ile kayıt ve seçim, kayıt sonrası otomatik seçim, hata ve taslağı koruyarak tekrar denemeyi doğruladı. Unsigned paketlenmiş Electron'da yalnız native klasör seçicisi taklit edildi: çevrimdışı 16 renkli Ember 16 kaydedildi, gerçek v1 dosyasının içeriği okundu, Project kapatılıp klasörü taşındı, renderer yeniden yüklendi ve palet aynı UUID ve renklerle seçildi; manifest ve palet byte'ları değişmedi, Axe ihlali yoktu. Var olan PNG import testinde klasör seçiminin asenkron tamamlanmasını bekleyen test senkronizasyonu düzeltildi.

`bun run verify` (103 Vitest testi, 25 report testi, tüm Rust sınamaları), `bun run package:smoke`, `bun run test:packaged` (11 geçti, 1 dev-only atlandı), `bun run test:electron saved-palettes` (1/1), `bun run knip` (yalnız mevcut yapılandırma önerileri), güncellenen yerel migrations komutu ve `bun run workflow:lint` geçti. Fiziksel native dialog, Windows, hosted CI ve imzalı dağıtım doğrulanmadı. Gerçek AI çağrısı veya dağıtım yapılmadı. PNG palet dönüşümü, Alpha/HD davranışı ve piksel regresyonu 08.02'nin kapsamındadır.

**Paper 03 güncellemesi (12 Aralık 2026).** Kayıtlı Palette’in adı ve renkleri Art Direction’da düzenlenir. Açık düzenleme isteği aynı UUID’ye atomik kaydedilir. Mevcut işlerin Palette snapshot’ları ve onaylanmış görseller korunur. New palette, kayıtlı Palette düzenlenirken ayrı bir oluşturma taslağı açar. Her taslak kaydetme veya iptale kadar kullanılabilir.

[Phase Specification](../spec.md)
