# 02 — Browse the Project Gallery

**What to build:** Katalog yeniden açılışta proje dosyalarını ve görünür aday/onay ayrımını sunar; dosyalardan gerektiğinde yeniden kurulabilir.

**Blocked by:**

- [17.01 Store the Image and Generation Record in the Project Folder](01-store-the-image-and-generation-record-in-the-project-folder.md) — taşınabilir sürümlü Generation Record.
- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.

**Status:** completed

- [x] Proje yeniden açıldığında şövalyenin onaylı Asset’i galeride bulunur. Onay bekleyen diğer adaylar yalnız adaylar arasında görünür.
- [x] Proje dosyalarından katalog yeniden kurulduğunda görseller ve üretim kayıtları erişilebilir kalır.

## Yerel kabul

12 Aralık 2026, macOS arm64, ürün SHA `f212ba6`.

- Gizli paketli Electron koşusunda taşınan proje çevrimdışı açıldı. Onaylı Asset ve bekleyen AI, yerel ve import Candidate'lar doğru görünümlerinde bulundu. Bozuk katalog yeniden kurulurken taşınabilir kayıtların byte'ları korundu. [Paketli galeri testi](../../../../../apps/desktop/tests/library-gallery.e2e.test.ts)
- Rust testleri yeni veya eksik katalogdan oluşturmayı, bozuk SQLite kurtarmasını, v1–v2 geçiş ve geri almayı ve eksik medyanın tek sonuç önizlemesine etkisini sınadı. [Katalog entegrasyonu](../../../../../crates/core/tests/library_catalog.rs)

[Phase Specification](../spec.md)
