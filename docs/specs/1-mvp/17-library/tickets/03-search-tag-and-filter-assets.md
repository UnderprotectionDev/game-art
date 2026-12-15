# 03 — Search, Tag, and Filter Assets

**What to build:** Ayşe onayladığı şövalyeyi proje galerisi içinde arar, etiketler ve etikete göre görünümü daraltır.

**Blocked by:**

- [17.02 Browse the Project Gallery](02-browse-the-project-gallery.md) — yeniden açılabilen proje galerisi.

**Status:** completed

- [x] Kullanıcı asset'leri arar, etiketler ve etikete göre filtreler.
- [x] Etiketler proje kapatılıp açıldıktan sonra korunur; etiketle filtre onaylı şövalyeyi bulur.

## Yerel kabul

12 Aralık 2026, macOS arm64, ürün SHA `f212ba6`.

- Paketli koşular onaylı şövalyenin kayıtlı AI prompt'uyla aranmasını, etiket eklenmesini, metin ve kesin etiket filtresinin birlikte çalışmasını ve taşınıp yeniden açılan projede aynı onaylı Asset'in bulunmasını doğruladı. [Paketli etiket testi](../../../../../apps/desktop/tests/library-tags.e2e.test.ts) · [Kayıttan arama testi](../../../../../apps/desktop/tests/library-record.e2e.test.ts)
- Rust entegrasyonu etiketlerin katalog yeniden kurulduğunda ve Asset'e yeni Revision eklendiğinde korunmasını sınadı. [Katalog ve etiket entegrasyonu](../../../../../crates/core/tests/library_catalog.rs)
- Takip doğrulamasında **All tags** boşken fareyle açıldı ve **No saved tags yet** mesajını gösterdi. Kullanıcı etiketi yazıp doğrudan **Save tags** ile kaydedebildi. Proje yeniden açıldığında etiket menüden fareyle seçildi. [Paketli menü testi](../../../../../apps/desktop/tests/library-tags.e2e.test.ts)

[Phase Specification](../spec.md)
