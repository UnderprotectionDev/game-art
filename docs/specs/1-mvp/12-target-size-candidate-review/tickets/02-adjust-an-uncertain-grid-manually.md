# 02 — Adjust an Uncertain Grid Manually

**What to build:** Belirsiz adayda piksel ölçüsü ve kayma elle değiştirilir; sadece ilgili adayın yerel önizlemesi yenilenir ve diğerleri korunur.

**Blocked by:**

- [12.01 Preview Candidates at Target Size](01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.
- [12.03 Evaluate Grid Detection on Sample Candidates](03-evaluate-grid-detection-on-sample-candidates.md) — belirsiz tespitin işaretlenme ölçütü.

**Status:** implemented — local Rust, renderer and hidden packaged Electron evidence (10 Dec 2026)

**Scope condition:** [12.03 kararı](03-evaluate-grid-detection-on-sample-candidates.md) otomatik tespiti yeterince güvenilir bulursa önizleme varsayılan olarak otomatik düzeltmeyi kullanır; bulmazsa ilgili adaylar belirsiz işaretlenir ve elle ayar yolu öne çıkar.

- [x] Grid belirsiz aday işaretlenir ve kullanıcı o adayın piksel ölçüsü ile kaymasını değiştirince önizleme yenilenir.
- [x] Dört adayın özgün ve düzeltilmiş 32×32 görüntüleri incelenir; bulanık aday belirsiz işaretlenip yalnız o adayın grid parametresi değiştirilir. Seçim yeni AI işi oluşturmadan doğru görsel durumu onaya taşır.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- Seçili Candidate kartı, 06.2 editörüyle aynı grid measurement (X/Y pitch, X/Y phase, çeyrek piksel), Source overlay ve aspect fit kontrollerini kullanır. **Update local preview** mevcut `editing.previewPixelGrid` komutuyla yalnız o kartın immutable Source'undan hedef ölçüyü yeniden hesaplar. Belirsiz tespit manuel ayarla otomatik güvenilirlik/onay iddiasına dönüşmez. Gönderilmemiş ayarlar açıkça işaretlenir; geçersiz, pending, failed veya eşleşmeyen sonuç seçilemez. Hata yerel Retry yoluna sahiptir.
- Store yalnız aktif review kartı/overlay ve canvas durumunu, TanStack Form fit taslağını, Query mevcut otomatik sonucu ve explicit preview mutation'ın input/sonucunu taşır. Kartın Project/Job/Slot/Attempt/Candidate ve mount kapsamı ayrıdır; eski işlem diğer karta veya yeniden açılan review'a sonuç bağlayamaz. Güncel hedef PNG decode edildikten sonra editor sınırına tam preview (input Candidate, Source, target SHA-256, gerçek tarif ve PNG) ile request ve Job/Slot/Attempt kimliği verilir. **Open in Editor** bu PNG ve pitch/phase/fit/Target Size değerleriyle başlar. Kaydetme veya Approval otomatik yapılmaz; Approval 13.01 kapsamındadır.
- Rust generation entegrasyonu dört 32×32 Candidate içinden arşivlenmiş belirsiz iksiri pitch X=19/Y=20, phase X=0.5/Y=9.5 ile yeniden hazırlar; hedef RGBA değişirken diğer hedefler, Source byte'ları, Job journal ve provider çağrı sayısı değişmez. Tekrarlanan aynı tarif ve PNG/hash eşittir. Bunlar 12.03'teki deneme değerleridir; doğru global grid veya estetik başarı garantisi değildir. Renderer RTL klavyeyle seçim, değişiklik, typed hata/pending, retry, diğer karta seçim sırasında geç sonuç, başka Attempt ve yeniden açılış izolasyonu ile exact editor payload'ını sınar.
- [Gizli paketli Electron ekran görüntüsü](../evidence/manual-grid-comparison.png): dört-slot offline senaryosunda Slot 3'ün manuel grid'i, diğer üç kartın değişmeyen 1:1 RGBA'sı, yeniden hesaplanan Slot 3'ün doğru Target Size'ı ve editor başlangıç PNG'sinin aynı RGBA'ya sahip olduğu doğrulandı. Yeni provider çağrısı/Job veya kalıcı dosya yok; sahte provider ve arşivlenmiş gerçek Source fixture'ları kullanıldı.

**Doğrulama:** `bun run verify` (158 Vitest, 25 report testi, Rust workspace/Clippy), `bun run package:smoke`, arka planda `bun run test:packaged apps/desktop/tests/generation-jobs.e2e.test.ts apps/desktop/tests/pixel-grid.e2e.test.ts` (3/3), `bun run knip` (yalnız mevcut yapılandırma önerileri). Yeni bağımlılık, gerçek AI kotası veya dağıtım yok. Fiziksel Retina ekran, imzalı kurucu ve diğer işletim sistemleri doğrulanmadı.

[Phase Specification](../spec.md)
