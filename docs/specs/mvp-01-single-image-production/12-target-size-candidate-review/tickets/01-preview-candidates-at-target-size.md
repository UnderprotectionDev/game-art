# 01 — Preview Candidates at Target Size

**What to build:** Dört adayın büyük özgün görseli yanında hedef ölçüdeki otomatik düzeltme gösterilir. Kılıç ucu gibi ayrıntılar seçime esas olur.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — hedef grid’e oturtulmuş pikseller.
- [11.01 View at 1:1 While Editing](../../11-real-size-view/tickets/01-view-at-1-1-while-editing.md) — gerçek piksel ölçüsünde önizleme.
- [12.03 Evaluate Grid Detection on Sample Candidates](03-evaluate-grid-detection-on-sample-candidates.md) — otomatik tespitin doğruluğu ve önizleme güvenilirliği kararı.

**Status:** completed — local acceptance verified (10 Dec 2026)

**Scope condition:** [12.03 kararı](03-evaluate-grid-detection-on-sample-candidates.md) otomatik tespiti yeterince güvenilir bulursa önizleme varsayılan olarak otomatik düzeltmeyi kullanır; bulmazsa ilgili adaylar belirsiz işaretlenir ve elle ayar yolu öne çıkar.

- [x] Her aday özgün, hedef ölçülü 1:1 ve büyütülmüş hâliyle yeni AI işi açmadan gösterilir.
- [x] Kılıç ucunun 32×32’de kaybolduğu aday önizlemede ayırt edilir.
- [x] İncelenen adayın hedef ölçüdeki düzeltmesi seçili adayla eşleşir.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- Aynı Job Detail yüzeyinde **Compare at target size** açıldığında doğrulanmış her pixel-art Candidate için değişmez **Original Source**, exact Target Size'daki geçici hazırlanmış PNG'nin 1:1 ve nearest büyütülmüş görünümü, Source/Candidate kimliği, grid sonucu, palet ve saydamlık bilgisi görünür. Bekleyen/eksik/başarısız slot kendi iş durumunu korur; palette hazırlığı tamamlanmamış yalnız Source seçilemez. HD kartı mevcut Source/Candidate görünümünü korur; HD boyut hazırlığı 20.01'e aittir. Açık "No grid correction" seçimi belirsiz tespit olarak gösterilmez; hedef alan örneklemesi ile hazırlanır.
- [12.03](03-evaluate-grid-detection-on-sample-candidates.md) kriterleri ve v2 grid algoritması Rust `editing`'de tek sahibinden kullanılır. `previewPixelGrid` mevcut `ApplyPixelGridInput` (manual grid, fit, palette, alpha) ile çalışır; immutable Source ve seçili giriş Candidate kimliği/hash'i, gerçek tarif, hedef PNG/hash'i ve görünür alfa bilgisi döner. Palette Lock'lu giriş Candidate ayrıca doğrulanır. Önizleme ve mevcut Apply aynı hazırlama yolunu paylaşır; review açıkça kayıtlı no-grid niyetini korur, Editör'deki explicit Apply grid correction eski davranışını korur. Geçici önizleme yeni kalıcı Candidate kimliği, dosya veya Job üretmez. Napi-rs AsyncTask mevcut Project lease/iptal sınırında çalışır; Buffer → worker data URL → oRPC/Zod → TanStack Query. Renderer CSS Grid ve 06.1 ortak Canvas 2D viewer'ı kullanır; 1:1 çizim gerçek DPR'yi hesaba katar. TanStack Store yalnız açık karşılaştırma ve seçimin tam giriş/Source/hedef hash + tarif kimliğini taşır; preview verisi Query'de kalır. Yüklenmeyen, hatalı veya eski kimlikli sonuç seçilemez. Manuel compact kontrol (12.02), HD resample (20.01), kalıcı Candidate/Approval (13.01) kapsam dışıdır; Approval gösterilen exact önizlemeyi kaydetmeli, sessizce Source'a dönmemelidir.
- **Güncel durum (24 Aralık 2026):** Yukarıdaki v2, 10 Aralık’taki grid algoritmasıdır. Kod bugün grid tarifini v4, palet eşlemeli tarifi v5 olarak kaydeder. [`pixel_grid.rs`](../../../../../crates/core/src/editing/pixel_grid.rs)
- **Dört-slot regresyonu:** [iki sentetik kılıç ucu ve iki arşivlenmiş gerçek Candidate](../../../../../crates/core/tests/fixtures/target-review/README.md). Yeni AI çağrısı yok; local fake provider'dan dört doğrulanmış Slot. Slot 1'in (25,5) hedef pikseli RGBA (255,240,0,255), Slot 2'nin kaybolan ucu (0,0,0,0); Source'ta ince uç mevcuttur. Slot 3 belirsiz, Slot 4 güvenilir grid. Rust generation entegrasyonu dört exact 32×32 sonucu, giriş/Source eşleşmesini, değişmeyen Source ve Job journal'ı doğrular. Palette-prepared Candidate örneğinde preview ve explicit Apply PNG/hash eşitliği, korunan palet, kayıp prepared Candidate hatası ve değişmeyen raw Source; no-grid ve HD reddi; TS/Rust ortak metadata/hata fixture'ı. Renderer RTL klavye seçimi, eksik slot, loading, stale kimlik ve typed retry. Paketli Electron'da terminal bekleyen ilk Candidate ve dört-slot aynı yüzeyde, offline 1:1 DPR/backing-store 32×32, 4× nearest 128×128 her piksel bloğu, farklı kılıç uçları ve belirsizlik uyarıları, klavyeyle seçim ve yeni provider çağrısı/dosya olmadığının kontrolü.
- [Gizli paketli Electron ekran görüntüsü](../evidence/target-comparison.png): Slot 1/2 sentetik kılıç regresyonları, Slot 3/4 gerçek arşivlenmiş iksirler, Slot 3 seçili. Gerçek AI veya fiziksel ekran doğrulaması değildir. Onay/13 ve manuel ayar/12.02 kabulü bu ticket'ta yapılmadı.

**Doğrulama:** macOS arm64, locked Bun/Cargo; `bun run verify` (157 Vitest, 25 report testi, Rust workspace/Clippy), `bun run package:smoke`, arka planda `bun run test:packaged apps/desktop/tests/generation-jobs.e2e.test.ts apps/desktop/tests/pixel-grid.e2e.test.ts` (ilk koşu 3/3; son screenshot koşusunda mevcut grid testi 30 s timeout, ayrı aynı paket rerun 1/1; generation 2/2), `bun run knip`. Mevcut Rayon unused-manifest uyarısı ve Knip yapılandırma önerileri yeni bağımlılık değildir. Hosted CI, imzalı dağıtım, Retina fiziksel ekran geçişi ve Windows/Linux bu ticket'ta çalıştırılmadı.

**Nihai entegrasyon:** [12.02 doğrulama kaydı](02-adjust-an-uncertain-grid-manually.md#nihai-entegrasyon-doğrulaması-10-aralık-2026) düzeltilmiş son ürün koduyla bu ticket'ın testlerini de kapsar.

**Kanıt güncellemesi (17 Aralık 2026):** Yukarıda anılan renderer RTL testi (`apps/desktop/tests/candidate-comparison.test.tsx`) `89cbe524` ile silindi. Hedef ölçü inceleme davranışını şimdi [`generation-jobs.e2e.test.ts`](../../../../../apps/desktop/tests/generation-jobs.e2e.test.ts) (dört-slot offline inceleme, 1:1 ve 4× nearest), [`prepared-selection.test.ts`](../../../../../apps/desktop/tests/prepared-selection.test.ts) (hazırlanmış önizlemenin exact Candidate ve isteğe bağlanması) ve [`generation_jobs.rs`](../../../../../crates/core/tests/generation_jobs.rs) kanıtlar. Klavye seçimi, loading ve typed retry için renderer düzeyinde ayrı test yok.

[Phase Specification](../spec.md)
