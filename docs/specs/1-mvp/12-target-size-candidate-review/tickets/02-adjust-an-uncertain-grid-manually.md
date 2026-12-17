# 02 — Adjust an Uncertain Grid Manually

**What to build:** Belirsiz adayda piksel ölçüsü ve kayma elle değiştirilir; sadece ilgili adayın yerel önizlemesi yenilenir ve diğerleri korunur.

**Blocked by:**

- [12.01 Preview Candidates at Target Size](01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.
- [12.03 Evaluate Grid Detection on Sample Candidates](03-evaluate-grid-detection-on-sample-candidates.md) — belirsiz tespitin işaretlenme ölçütü.

**Status:** completed — approval handoff verified (17 Dec 2026)

**Scope condition:** [12.03 kararı](03-evaluate-grid-detection-on-sample-candidates.md) otomatik tespiti yeterince güvenilir bulursa önizleme varsayılan olarak otomatik düzeltmeyi kullanır; bulmazsa ilgili adaylar belirsiz işaretlenir ve elle ayar yolu öne çıkar.

- [x] Grid belirsiz aday işaretlenir ve kullanıcı o adayın piksel ölçüsü ile kaymasını değiştirince önizleme yenilenir.
- [x] Dört adayın özgün ve düzeltilmiş 32×32 görüntüleri incelenir; bulanık aday belirsiz işaretlenip yalnız o adayın grid parametresi değiştirilir. Seçim yeni AI işi oluşturmadan doğru görsel durumu onaya taşır.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- **Açık kriter:** İnceleme, yerel ayar ve seçimin editöre taşınması doğrulandı. Seçimin onaya taşınması, onay işlemi (13.01) henüz olmadığı için doğrulanmadı; 17 Aralık 2026 kanıt güncellemesi bunu kapatır.

- Seçili Candidate kartı, 06.2 editörüyle aynı grid measurement (X/Y pitch, X/Y phase, çeyrek piksel), Source overlay ve aspect fit kontrollerini kullanır. **Update local preview** mevcut `editing.previewPixelGrid` komutuyla yalnız o kartın immutable Source'undan hedef ölçüyü yeniden hesaplar. Belirsiz tespit manuel ayarla otomatik güvenilirlik/onay iddiasına dönüşmez. Gönderilmemiş ayarlar açıkça işaretlenir; geçersiz, pending, failed veya eşleşmeyen sonuç seçilemez. Hata yerel Retry yoluna sahiptir.
- Store yalnız aktif review kartı/overlay ve canvas durumunu, TanStack Form fit taslağını, Query mevcut otomatik sonucu ve explicit preview mutation'ın input/sonucunu taşır. Kartın Project/Job/Slot/Attempt/Candidate ve mount kapsamı ayrıdır; eski işlem diğer karta veya yeniden açılan review'a sonuç bağlayamaz. Güncel hedef PNG decode edildikten sonra editor sınırına tam preview (input Candidate, Source, target SHA-256, gerçek tarif ve PNG) ile request ve Job/Slot/Attempt kimliği verilir. **Open in Editor** bu PNG ve pitch/phase/fit/Target Size değerleriyle başlar. Kaydetme veya Approval otomatik yapılmaz; Approval 13.01 kapsamındadır.
- Rust generation entegrasyonu dört 32×32 Candidate içinden arşivlenmiş belirsiz iksiri pitch X=19/Y=20, phase X=0.5/Y=9.5 ile yeniden hazırlar; hedef RGBA değişirken diğer hedefler, Source byte'ları, Job journal ve provider çağrı sayısı değişmez. Tekrarlanan aynı tarif ve PNG/hash eşittir. Bunlar 12.03'teki deneme değerleridir; doğru global grid veya estetik başarı garantisi değildir. Renderer RTL klavyeyle seçim, değişiklik, typed hata/pending, retry, diğer karta seçim sırasında geç sonuç, başka Attempt ve yeniden açılış izolasyonu ile exact editor payload'ını sınar.
- [Gizli paketli Electron ekran görüntüsü](../evidence/manual-grid-comparison.png): dört-slot offline senaryosunda Slot 3'ün manuel grid'i, diğer üç kartın değişmeyen 1:1 RGBA'sı, yeniden hesaplanan Slot 3'ün doğru Target Size'ı ve editor başlangıç PNG'sinin aynı RGBA'ya sahip olduğu doğrulandı. Yeni provider çağrısı/Job veya kalıcı dosya yok; sahte provider ve arşivlenmiş gerçek Source fixture'ları kullanıldı.

**Doğrulama:** `bun run verify` (158 Vitest, 25 report testi, Rust workspace/Clippy), `bun run package:smoke`, arka planda `bun run test:packaged apps/desktop/tests/generation-jobs.e2e.test.ts apps/desktop/tests/pixel-grid.e2e.test.ts` (3/3), `bun run knip` (yalnız mevcut yapılandırma önerileri). Yeni bağımlılık, gerçek AI kotası veya dağıtım yok. Fiziksel Retina ekran, imzalı kurucu ve diğer işletim sistemleri doğrulanmadı.

## Nihai entegrasyon doğrulaması (10 Aralık 2026)

`ba15b47c9a00c67cb9920731ffa46aea5eb57135` ürün kodu, macOS arm64: üç ticket tek entegrasyon dalında. Standards incelemesindeki üç bulgu (Project kapanışında artifact hata sınıflandırması, viewer hazır durumunun Store'lar arasında kopyalanması, güven eşiklerinin tekrarı) düzeltildi. Core artık iptal edilen Project işlemini `PROJECT_REQUIRED` olarak ayırır; mevcut Palette-prepared Candidate testi kapanmış lease'i de kapsar. Viewer'ın durumunu hem canvas hem karşılaştırma aynı Store'dan okur; güven eşikleri ortak predicate'tedir. Spec incelemesinde kapsam ihlali yoktur.

`bun run verify` (158 Vitest, 25 rapor testi, Rust workspace/Clippy; 16 pixel-grid testi), `bun run package:smoke`, gizli `bun run test:packaged` (16 geçti, 1 development-only senaryo atlandı), gizli `bun run test:electron` (17/17), `bun run knip` ve `bun run workflow:lint` geçti. Bu teslimde yeni gerçek AI isteği veya kota, foreground pencere, hosted CI, imzalı dağıtım veya fiziksel Retina ekran geçişi yoktur. [Güncel paketli ekran görüntüsü](../evidence/manual-grid-comparison.png) aynı ürün kodu koşusundan. Guide ilişkisinin ürün sözleşmesine eklenmesi [12.03 notunda](03-evaluate-grid-detection-on-sample-candidates.md) açık kalan önceki sınırdır; ayrı onay işlemi 13.01'e aittir.

**Kanıt güncellemesi (17 Aralık 2026):** Yukarıda anılan renderer RTL testi (`apps/desktop/tests/candidate-comparison.test.tsx`) `89cbe524` ile silindi; bir test grid editörünü de kapsayan `pixel-grid.test.tsx` `020faac3` ile kaldırıldı. Manuel grid ve onay aktarımı şimdi [`generation-jobs.e2e.test.ts`](../../../../../apps/desktop/tests/generation-jobs.e2e.test.ts) içindeki `tracks real fake-provider PNG events separately from terminal outcomes and first-turn availability` testinde kanıtlanır: yalnız belirsiz Slot pitch X=19/Y=20, phase X=0.5/Y=9.5 ile yeniden hazırlanır, editör aynı değerlerle açılır, offline **Approve new Asset** ile yazılan Revision PNG'si onay diyaloğundaki önizlemenin byte'larıyla aynıdır, kayıt `lineage` seçilen Candidate'ı ve `manualGrid` tarifini taşır, Source kayıtları değişmez ve sağlayıcı istek sayısı 5'te kalır (yeni AI işi yok). Bu nedenle açık kalan kriter kapatıldı.

[Phase Specification](../spec.md)
