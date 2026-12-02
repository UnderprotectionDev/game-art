# 01 — Store the Image and Generation Record in the Project Folder

**What to build:** Görselin yanında taşınabilir sürümlü JSON Generation Record tutulur; geçici sağlayıcı URL'si nihai yerel kayıt değildir.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** ready-for-agent

- [ ] Görsel ve yanındaki sürümlü üretim kaydı Finder'da proje klasöründe görünür ve klasörle taşınabilir.
- [ ] Proje kapatılıp açıldıktan sonra görsel ve üretim kaydı aynı yerde bulunur.
- [ ] Kayıtta gerçek source SHA, sürüm, girdi ve artifact/turn ayrımı yeniden açıldığında korunur.
- [ ] Kayıt sözleşmesinin AI ve yerel türleriyle taşınabilir JSON roundtrip sınanır; bilinmeyen referans/ayar açıkça doğrulanamadı, geçersiz kayıt reddedilir. Turn ve görsel durumu ayrı, Source/çıktı hash’i ve soy ilişkisi korunur.

[Phase Specification](../spec.md)
