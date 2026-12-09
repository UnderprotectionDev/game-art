# 01 — Correct the Pixel Grid

**What to build:** Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** implemented — real-candidate verification pending

- [x] Kenarları yumuşamış 32×32 hedefli adayda her grid hücresi tek bir renge indirilir ve sonuç 32×32 olarak okunur.
- [x] Düzeltme yereldir ve çevrimdışı çalışır; Source değişmez.
- [x] React Strict Mode altında canvas açılıp kapatılır ve yeniden bağlanır. Aynı etkileşim için tek çizim döngüsü çalışır.
- [ ] 32 ve 64 hedeflerinde grid tespitini temiz ve belirsiz gerçek adaylarda dene; belirsiz sonuç otomatik doğrulanmış sayılmaz.
- [ ] Aynı gerçek kaynak 16×16, 32×32, 64×64, 128×128 hedefleri için hazırlanır; yeniden açılan PNG her hedefi tam karşılar. Native provider size alanı gönderilmez.
- [x] Grid pitch/phase belirsiz ise aday uyarılır; elle grid ölçüsü/kayma ve pad/crop seçimi özgün Source’u değiştirmez.

**Yerel doğrulama (9 Aralık 2026, macOS arm64):** Rust `editing` korunmuş Source'u Project yazma sahipliği ile okur; X/Y pitch/phase önerisini alfa ağırlıklı kenar ve hücre içi tutarlılıktan hesaplar. Güven yetersizse alan örneklemesi kullanılır ve sonuç inceleme bekler. Elle pitch/phase, saydam pad veya açık crop, isteğe bağlı kaydedilmiş Palette ve alfa eşiği aynı Source üzerinden tekrar uygulanır. Arka plan saydamlığının kendi başına onay anlamına gelmediği gibi, otomatik grid tahmini de onay değildir; görünür Source silueti crop alanı dışında kalırsa uyarı verilir. Sürüm 1 yerel tarif, hedef ölçü, ayarlar, Source hash/kimliği ve ayrı Candidate PNG/kimliği saklanır; PNG yeniden decode edilip doğrulanır. HD adaya bu işlem kendiliğinden uygulanmaz.

- `cargo test -p gameartcraft-core --locked --test pixel_grid`: 7 entegrasyon testi; sürümlü 128×128 yumuşak grid fixture'ında decode edilen 32×32 PNG'nin **her** RGBA değeri, belirsiz fixture'da 16/32/64/128 exact ölçüler, pad/crop ve kayma, deterministik tekrar, Source'un byte düzeyinde korunması, proje yeniden açılışı, 16-bit alfa ağırlıklı alan örneklemesi, palet/eşik ve saklanmış AI kayıt fixture'ından yerel hazırlama. Ortak TS/Rust sözleşme örnekleri ve oRPC hata/yanıt testleri geçti.
- RTL Strict Mode testinde callback ref temizliği ve frame kuyruğu, aç/kapat/yeniden bağlanma, ayar değişikliği başına tek draw, offline gönderim, yazma hatası ve belirsizlik uyarısı doğrulandı. Gizli Electron kabul testi gerçek Canvas 2D draw sayısını, çevrimdışı klavye etkileşimini, kaydedilmiş 32×32 PNG'nin yeniden decode edilmesini, Source PNG/kaydının değişmediğini, yeniden açılışı ve boş AI Job listesini doğruladı; sahte sağlayıcı çalıştırılmadı.
- Son doğrulama: `bun run verify` (131 Vitest, 25 rapor testi, Rust workspace ve Clippy), `bun run package:smoke`, gizli `bun run test:packaged` (15 geçti, 1 dev-only atlandı), `bun run knip`, `bun run workflow:lint` geçti. Grid kabul testinin ilk tam paket koşusunda 30 sn timeout yaşandı; başlangıç bekleme ve frame gözlemi düzenlenip Axe Legacy Mode ile hedef test ve tam paket koşusu geçti. Tüm geliştirme Electron paketi testleri ayrı yürütülmedi; grid hedef testi geliştirme Electron üzerinde de geçti.
- **Açık:** 32 ve 64 hedeflerinde temiz/belirsiz gerçek Codex adayları ile değerlendirme ve aynı gerçek Source'un 16/32/64/128 teslimi yapılmadı; önceki gerçek üretim kabulünün taşınabilir Source'ları bu koşuda erişilebilir bulunmadı. Yeni gerçek AI çağrısı yapılmadı. 06.02'nin native size içermeyen mevcut sağlayıcı sözleşmesi değiştirilmedi; fixture'lar gerçek aday kanıtı sayılmadı. Otomatik grid güven eşikleri geçicidir, 12.03'teki gerçek örnek değerlendirmesi ve onaylı logical grid guide ilişkilendirmesi bu dilimde karara bağlanmadı.

[Phase Specification](../spec.md)
