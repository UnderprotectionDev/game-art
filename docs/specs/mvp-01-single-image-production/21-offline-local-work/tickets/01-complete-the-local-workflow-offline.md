# 01 — Complete the Local Workflow Offline

**What to build:** İnternet veya oturum yokken kullanıcı mevcut projeden içe alınan görseli yerel grid, chroma, renk, silgi ve ölçekle düzeltir, onaylar, PNG alır.

**Blocked by:**

- [17.02 Browse the Project Gallery](../../17-library/tickets/02-browse-the-project-gallery.md) — yeniden açılabilen proje galerisi.
- [18.01 Validate the Exported PNG](../../18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [15.02 Create a Local Color Variant](../../15-palette-color-tools/tickets/02-create-a-local-color-variant.md) — kaynak renkleri korunan onaylı varyant.
- [16.01 Manual Cleanup](../../16-manual-cleanup/tickets/01-manual-cleanup.md) — silgi ve geri alma ile temizlenmiş aday.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.
- [14.02 Adjust the Alpha Threshold from the Preserved Source](../../14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) — yerel chroma-key ile temizlenmiş görsel ve çevrimdışı eşik ayarı.

**Status:** partially verified — yerel kabul ölçütleri ve 14.02’nin yerel kabulü doğrulandı. 14.01 ve 14.03’ün deneysel koşulları açık (24 Aralık 2026)

- [x] İçe aktarılan PNG yerel araçlarla düzeltilip onaylanır ve dışa aktarılır; yeniden açılışta erişilebilir kalır.
- [x] Bağlantı kesikken proje açılır, galeri kullanılır, harici PNG içe alınır; grid, chroma-key, eşik, renk, silgi/geri alma, tam sayı ölçek, onay ve dışa aktarım tamamlanır. Yeniden açıldığında kaynak ve sonuç erişilir, AI iş günlüğünde yeni gönderim yoktur.
- [x] Önceden kaydedilmiş kaynak, seçim, açık renk eşlemesi ve algoritma sürümüyle önceki renk tarifini seed’siz ve bağlantısız uygula; ayrı malzeme varyasyonu seçilmişse kayıtlı seed de kullanılır. Aynı RGBA, kaynak hash’i, seçim dışı ve alfa korunur, AI işi oluşmaz.

## Yerel kabul

- Gizli macOS arm64 Electron test paketinde Chromium çevrimdışıyken mevcut proje ve Library açıldı. Tek PNG içe alındı ve harici dosya silindi. Aynı Candidate zincirinde chroma-key, alfa eşiği, 32×32 grid düzeltmesi, 2× tam sayı ölçek, açık renk eşlemesi ve silgi/geri alma uygulandı. Onaylı Revision’dan yazılan 64×64 PNG, beklenen RGBA değerleriyle karşılaştırıldı. Proje yeniden açılınca teslim tekrar okunabildi, Generation Record üzerinden özgün Source görüntülendi ve Source SHA-256 doğrulandı. İş günlüğünde önce, sonra ve yeniden açılışta 0 iş vardı. Yalıtılmış sahte Codex yürütülebiliri çağrılmadı. [Paketli Electron testi](../../../../../apps/desktop/tests/offline-local-work.e2e.test.ts)
- Rust entegrasyon testi, proje kapatılıp açıldıktan ve harici dosya silindikten sonra iki kayıtlı Generation Record’dan renk eşleme girişlerini yeniden kurdu. Seed’siz eşleme ve en büyük uint64 Local Seed ile malzeme varyasyonu önceki çıktılarını PNG baytları ve RGBA düzeyinde birebir yeniden üretti. Özgün Source baytları ve SHA-256, seçim kimliği ve hash’i, seçim dışı RGBA, alfa ve algoritma sürümü korundu. İş günlüğü boş kaldı. [Rust renk varyantı testi](../../../../../crates/core/tests/color_variant.rs)

## Computer Use ile macOS arayüzü

- `c71ad721` macOS arm64 test paketinde Chromium çevrimdışı durumdayken gerçek sistem diyaloglarıyla test projesi ve 128×128 PNG açıldı. Chroma-key, 32×32 grid düzeltmesi, 2× tam sayı ölçek ve Revision onayı uygulandı. Kaydedilen 64×64 PNG’de alfa doğrulandı.
- Proje kapatıldı ve paket temiz bir çevrimdışı oturumda yeniden başlatıldı. **Open written PNG** diskteki teslimi 64×64 gösterdi, **Preview original Source** özgün PNG’yi açtı ve kaynak SHA-256 eşleşti. **AI Edit** bağlantı açıklamasıyla devre dışıydı. SQLite iş günlüğünde 0 iş vardı.
- İlk koşuda klasör seçicisinin **Aç** düğmesi zaman zaman devre dışı kaldı. Davranış çevrimiçiyken ve GameArtCraft kodu içermeyen Electron 45.5.0 denemesinde de gözlendi. Başlangıç yolu vermek ve senkron seçim çağrısı takılmayı önlemedi. İlk koşuda seçiciyi iptal etmek ve uygulamayı yeniden başlatmak projeyi açmayı sağladı.
- Tekrar koşusunda aynı çevrimdışı GameArtCraft sürecinde gerçek klasör seçicisiyle dört açılış tamamlandı. PNG seçimi ve kaydetme sonrasında ilk Project yeniden açıldı. Ardından seçicinin iptali başlatıcıya döndü, farklı bir Project açıldı ve ilk Project'e dönüldü. **Open written PNG** 64×64 şeffaf teslimi okudu, çıktı baytları önceki teslimle eşleşti ve iş günlüğünde 0 iş vardı. Aynı makinede saf AppKit seçicisi de iki ardışık seçim tamamladı.

14.02’nin yerel kabulü doğrulanmış durumda. 14.01 ve 14.03’teki deneysel koşullar açık olduğu için 21.01’in bağımlılığı sürüyor. Bu koşuda fiziksel ağ kesintisi, gerçek hesap, Godot 4 kabulü ve imzalı/notarize dağıtım sınanmadı.

[Phase Specification](../spec.md)
