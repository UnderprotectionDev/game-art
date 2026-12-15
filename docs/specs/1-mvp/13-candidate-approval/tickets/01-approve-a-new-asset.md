# 01 — Approve a New Asset

**What to build:** Onay öncesinde Candidate, proje kayıtlarında onaylı Asset durumuna geçmez. Bu ayrım galeri hazır olduğunda kütüphanede de doğrulanır. İlk onay bir Asset kimliği ve korunmuş ilk Revision üretir.

**Blocked by:**

- [12.01 Preview Candidates at Target Size](../../12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.

**Status:** completed — local acceptance verified (10 Dec 2026)

- [x] Seçilen aday ilk Revision’ıyla yeni Asset olur; pixel art adayı için hedef ölçüde düzeltilmiş önizleme sonraki düzenlemenin başlangıcıdır.
- [x] Onaydan önce proje kayıtlarında yalnız Candidate bulunur. Başarılı onayla bir Asset ve ona bağlı ilk Revision oluşur.
- [x] Başarısız kayıt Asset veya Revision oluşturmaz.
- [x] Doğrulanmış PNG/turn tamamlanamadı durumundaki aday onaylanır; Source, gerçek Attempt durumu ve ilk Revision saklanır. Eksik/bozuk PNG onayı reddedilir.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- Rust `assets::approve` seçilen Candidate kimliğini ve SHA-256 değerini doğrular. Geçici Target Size önizlemesinde gönderilen istek, Source/Candidate kanıtı, grid/palet/alpha tarifi ve PNG hash'i aynı Rust hazırlama yoluyla tekrar sınanır. Onay, immutable Source'u veya Candidate kaydını değiştirmeden exact hazırlanmış PNG'yi ilk Revision olarak yayımlar. Önceden kaydedilmiş yerel Candidate doğrudan kendi doğrulanmış PNG'siyle onaylanabilir. Yeni Asset/Revision kimlikleri tek atomik dizin rename işlemiyle görünür; aynı içeriğin tekrar onayı aynı kimliği döndürür. Farklı/eski önizleme, eksik/bozuk PNG ve tamamlanmamış palet hazırlığı onaylanmaz.
- Approval kaydı önceki Candidate kimliğini Lineage'da tutar; gerçek Job/Slot/Attempt ve terminal durumu bağlı Candidate kaydında korunur. Yeni Revision açık Project içinde ve yeniden açılışta onaylı kimlikle okunabilir ve referans seçilebilir; başka aday onaylanmaz, Export başlamaz. İlk Revision'ın target PNG'si sonraki düzenleme için korunur; aynı Asset'e düzeltme açma ve bağımsız Variant amacı 13.02/13.03 kapsamındadır.
- Review ve Editor üzerinden ortak **Approve new Asset** diyalogu, exact preview, Candidate/Source kimliği, incomplete-turn uyarısı, saving, typed failure/retry ve başarılı Asset/Revision kimliklerini gösterir. Offline TanStack Query/oRPC/native AsyncTask taşıma yolunda yalnız metadata ve kimlik gönderilir; Rust yazma sahibidir. İsim alanı için Paper önerisi ürün kararı değildir; isim kuralı bu ticket'ta belirlenmedi.
- Rust `candidate_approval` (3 test): onaydan önce yalnız Candidate kayıtları, tek ilk Revision, exact 32×32 RGBA ve değişmeyen Source, tekrar onayı, stale/bozuk/eksik PNG reddi, yazma izni hatasında kalıcı Asset/Revision oluşmaması, başarılı retry, açık ve yeniden açılmış projede sonuç. `generation_jobs` (12 test): doğrulanmış fakat terminal başarısız Candidate onayı, Job/Attempt ve PNG ayrımı korunur. Ortak TS/Rust fixture, oRPC typed hata ve RTL klavye/Cancel/offline failure-retry testleri. Paketli Electron dört adayın elle ayarlanan seçili sonucunu offline onaylar, yayımlanan PNG'yi ekrandaki exact PNG ile byte düzeyinde karşılaştırır; diğer kayıtlar ve provider çağrı sayısı değişmez.

**Doğrulama:** macOS arm64, locked Bun/Cargo; `bun run verify` (169 Vitest, 25 report testi, Rust fmt/Clippy/workspace testleri), `bun run package:smoke`, gizli `bun run test:packaged apps/desktop/tests/generation-jobs.e2e.test.ts apps/desktop/tests/pixel-grid.e2e.test.ts apps/desktop/tests/png-import.e2e.test.ts` (4/4), `bun run knip`, `actionlint .github/workflows/ci.yml`. Mevcut kullanılmayan Rayon manifest uyarısı / Knip yapılandırma önerileri korundu. CI pixel-regression listesine approval RGBA testi eklendi; hosted CI, gerçek AI, fiziksel ekran, imzalı dağıtım ve diğer OS'ler bu yerel kabul koşusunda çalıştırılmadı.

[Phase Specification](../spec.md)
