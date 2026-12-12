# 01 — Store the Image and Generation Record in the Project Folder

**What to build:** Görselin yanında taşınabilir sürümlü JSON Generation Record tutulur; geçici sağlayıcı URL'si nihai yerel kayıt değildir.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** completed

- [x] Görsel ve yanındaki sürümlü üretim kaydı Finder'da proje klasöründe görünür ve klasörle taşınabilir.
- [x] Proje kapatılıp açıldıktan sonra görsel ve üretim kaydı aynı yerde bulunur.
- [x] Kayıtta gerçek source SHA, sürüm, girdi ve artifact/turn ayrımı yeniden açıldığında korunur.
- [x] Kayıt sözleşmesinin AI ve yerel türleriyle taşınabilir JSON roundtrip sınanır; bilinmeyen referans/ayar açıkça doğrulanamadı, geçersiz kayıt reddedilir. Turn ve görsel durumu ayrı, Source/çıktı hash’i ve soy ilişkisi korunur.

## Yerel kabul

12 Aralık 2026, macOS arm64, ürün SHA `f212ba6`.

- Gizli paketli Electron koşusu, taşınan klasörü açıp yan yana PNG ve sürümlü JSON dosyalarının aynı göreli yollarda ve byte eşitliğinde kaldığını doğruladı. Finder doğrulaması Electron shell sınırındaki hedefi ve o klasördeki gerçek dosyaları kapsadı. [Paketli yeniden açma testi](../../../../../apps/desktop/tests/project-reopen.e2e.test.ts)
- Rust entegrasyonu gerçek PNG ölçü ve hash'lerini, AI ve yerel kayıt türlerini, prompt ve gerçekleşen ayarların kanıtını, görsel ve turn durumunun ayrımını, soy ilişkisini ve geçersiz kayıt reddini sınadı. [Generation Job kayıtları](../../../../../crates/core/tests/generation_jobs.rs) · [Project kayıt doğrulaması](../../../../../crates/core/tests/project_reopen.rs)

[Phase Specification](../spec.md)
