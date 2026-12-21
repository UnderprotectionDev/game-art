# 01 — View at 1:1 While Editing

**What to build:** Kullanıcı yakınlaştırma yaparken gerçek dosya ölçüsünü görebilir ve bir görsel pikseline karşılık bir çizim yüzeyi pikseline dönebilir.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** implemented — fiziksel Retina ve ekran değişimi kabulü bekliyor

- [x] Kullanıcı yakınlaştırıp 1:1'e döner ve okunan ölçüyü görür.
- [ ] Retina ekranda ve ekran değişiminde 1:1 dönüş ve ölçü gösterimi fiziksel cihazda sınanır.
- [ ] Manuel kanıt: Pencere Retina ile farklı ölçekli bir ekran arasında taşındığında ve PNG yeniden açıldığında 1:1 çizim kaynak piksellerini doğru gösterir.

**Yerel uygulama ve doğrulama (9 Aralık 2026, macOS arm64):** Grid editörü Source, grid Candidate, integer scale Candidate ve Palette Lock Candidate için ortak Canvas 2D viewer kullanır. Fit/2×/4×/8× ve klavyeyle 1:1 geçişi yalnız görünümü değiştirir. 1:1 çizim tamponu görselin decode boyutundadır; CSS ölçüsü ekranın güncel `devicePixelRatio` değerine bölünür, pencere ölçeği değişiminde tekrar hesaplanır. Büyük görsel 1:1'de fit'e zorlanmaz; viewport klavyeyle kaydırılabilir. Grid overlay 1:1'de görüntü piksellerini örtmez. Source, grid hedefi, sonucu ve scale hedefi birbirinden ayrıdır; bozuk veya boyutu uyuşmayan preview için 1:1 etkinleşmez. Mevcut düzenleme oRPC komutları aynı şemayla gerçek boyutta PNG döndürür; galeri thumbnail sınırı değişmedi.

Red-green Rust testleri 320×96 Source ve Palette Lock sonucu, 320×320 scale sonucunu yeniden decode ederek tüm RGBA ve gerçek ölçü eşitliğini doğruladı. Renderer sahte oRPC testleri klavyeyle 4× → 1:1, 2 → 1 DPR media-query değişimi, Target Size ve preview ölçüsü uyuşmazlığı durumlarını sınadı. Gizli, imzasız macOS paketinde kaynak 128×128; hedef ve grid sonucu 32×32; ölçek sonucu 64×64 doğrulandı. Source canvas 1:1 çizimi yeniden decode edilen gerçek PNG'nin Canvas RGBA değerleriyle eşleşti. Chromium DPR emülasyonu sırasında 1:1 seçimi ve fiziksel piksel hesabı korundu; Source ve kayıt byte'ları değişmedi. Palette Lock ve grid akışında Axe başarılı. `bun run verify` (150 Vitest + 25 report testi, Rust workspace ve Clippy), `bun run knip`, `bun run package:smoke`, `bun run test:packaged` (15 geçti, 1 dev-only atlandı) başarılı.

**Açık:** Chromium ölçek emülasyonu gerçek ekran taşınmasının kanıtı değildir. Fiziksel Retina ve farklı ölçekli ekranlar arasında pencere taşıma, yeniden açılmış PNG için fiziksel çizim, ekran görüntüsü ve yazılı manuel kanıt alınmadı; son iki kabul maddesi bu nedenle açık. Teslim PNG'sini tekrar açma 11.02 sınırındadır. Gerçek AI çağrısı, imza veya dağıtım yapılmadı.

**Entegrasyon doğrulaması (9 Aralık 2026, macOS arm64, `309d0f3a4156c29288f5d6492b07bc8e8303e192`):** Standards incelemesinde iki tekrar eden PNG seçim akışı ortaklaştırıldı, Import ve Export seçimleri ayrı kaldı. Spec incelemesi kapsam içi kod eksikliği bulmadı. Birleşik sürümde `bun run verify`, `bun run knip`, `bun run package:smoke`, `bun run test:packaged` (16 geçti, 1 dev-only atlandı), `bun run test:electron` (17/17), actionlint ve çevrimdışı zizmor geçti. Retina veya fiziksel ekran değişimi bu koşularla kapatılmadı.

**Tech Stack inceleme düzeltmesi (9 Aralık 2026):** Ortak viewer konumu `structure.md` ve `pixel-regression` yol filtresine eklendi; editöre özgü TanStack Form taslağı editörde kaldı. Strict Mode yeniden bağlanma sonrasında tek pointer hareketinin bir kez işlendiği ve grid phase değerinin doğru güncellendiği Vitest ile doğrulandı. Fiziksel kabul maddeleri açık.

**Onaylı Revision düzenleme (12 Aralık 2026, `660b4f7`):** Pixel grid editörü, onaylı Revision'ın başlangıç görüntüsünü küçültülmüş önizleme yerine gerçek ölçülü PNG'den (`approvedRevisionPreview`) açar; paketli testte 1:1 doğrulandı.

**Ekran ölçeği regresyonu:** Editör ve ortak görüntüleyici medya sorgusunu güncel DPR üzerinden yeniden kurar. Paketli test pencere boyutu değişmeden 2 → 1,5 → 1,25 geçişlerini simüle eder ve 1:1 boyutu doğrular. Fiziksel ekran kabulü açık. [Paketli grid testi](../../../../../apps/desktop/tests/pixel-grid.e2e.test.ts)

**Geniş PNG regresyonu:** Paketli editörde 5000×1000 Revision, 1:1 görünümünde 5000×1000 piksel çizim tamponu ve sağ kenardaki özgün pikseliyle sınanır. Fiziksel ekran kabulü açık.

[Phase Specification](../spec.md)
