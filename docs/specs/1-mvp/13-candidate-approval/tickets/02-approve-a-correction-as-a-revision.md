# 02 — Approve a Correction as a Revision

**What to build:** Mevcut kimliğe ait düzeltme adayı onaylanınca yeni değişmez Revision etkinleşir; başarısız kayıt veya onay bekleyen aday etkin durumu değiştirmez.

**Blocked by:**

- [13.01 Approve a New Asset](01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — onaylı kaynaktan açılan adayın yerel grid düzeltmesi.

**Status:** completed for local acceptance

- [x] Mevcut asset için hazırlanan adayın onayı aynı Asset'e yeni revizyon ekler, öncekini değiştirmez.
- [x] Yeni şövalye onayı ilk Revision’ı oluşturur. İlk onaydan sonra bu Revision’dan açılan yerel düzeltme adayında grid düzeltilir. Bu ikinci aday onaylandığında aynı Asset’e yeni Revision eklenir. Başarısız kayıt ve onaysız değişiklik aktif revizyonu veya kaynakları değiştirmez.
- [x] Doğrulanmış aday/turn tamamlanamadı durumunda düzeltme onayı yeni Revision oluşturabilir; gerçek Attempt sonucu değişmez, önceki Revision korunur.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- Onaylı Revision, önceki exact PNG önizlemesi ve ölçüleri ile **Edit locally** üzerinden mevcut grid editörüne açılır. Grid Apply, değişmez Source üzerinden yeniden hazırlanan ayrı ve onay bekleyen Candidate kaydeder. Ortak onay diyalogu önceki Revision ile yeni sonucu yan yana gösterir; **Approve new Revision** aynı Asset kimliğini korur. Cancel, kayıt hatası ve onaysız Candidate aktif Revision'ı değiştirmez.
- `assets.approve` için isteğe bağlı `correctionParent`, parent Asset/Revision/Source kimliği ve SHA-256 taşır. Rust çekirdeği bu kimliği doğrulanmış yerel grid lineage'ına veya gerçek Candidate referansına bağlar; yalnız aktif parent için yeni Revision oluşturur. Yeni Revision'ın değişmez PNG ve kaydı, parent bağlantısıyla aynı atomik dizin yayımında görünür. Aktif Revision bu zincirin ucundan türetilir, ayrı ve yarım güncellenebilir bir pointer yazılmaz. `projects.current` ve yeniden açılış aynı aktifliği hesaplar. Aynı exact isteğin tekrarı aynı kaydı döndürür; artık aktif olmayan parent'tan başka bir Candidate'ın onayı reddedilir. 13.01'in yeni Asset ve 13.03'ün ayrı Variant davranışları korunur.
- Rust entegrasyon testleri 32×32 ilk Revision'dan 64×64 elle grid ayarlı Candidate'a geçişi, decode edilmiş RGBA eşitliğini, başarısız kayıt ve stale parent reddini, değişmez önceki PNG/Record ve Source byte'larını, yeniden açılışı ve idempotent onayı sınadı. Gerçek fake-provider Attempt'ı **Candidate / turn incomplete** olan bir sonuç açık correction parent ile yeni Revision olarak onaylandı; Job/Attempt sonucu, Source ve önceki Revision değiştirilmedi. Ortak TS/Rust fixture, correction intent, hata kodu ve aktif/önceki Revision kayıtlarını doğruladı.
- RTL ortak onay yüzeyinde correction önizlemesini, incomplete-turn uyarısını, exact isteği ve kayıt hatasını; gizli paketli Electron testi yerel grid Apply, Cancel, yazma izni hatası, Retry, aynı Asset'in yeni aktif ve önceki Revision görüntülerini ve offline yeniden açılışı doğruladı.

**Doğrulama (13.03 entegrasyonuyla birleştirilmiş macOS arm64):** `bun run verify` (172 Vitest, 25 report testi, Rust fmt/Clippy/workspace testleri), `bun run package:smoke`, gizli paketli correction, generation-jobs ve smoke testleri (4 geçti, 1 dev-only atlandı) geçti. Grid regresyonunun ilk geniş paket koşusunda canvas draw-count assertion'ı başarısız oldu; son birleşik pakette izole `pixel-grid.e2e.test.ts` tekrar koşusu (1/1) geçti. `bun run knip` correction dalında geçti (mevcut yapılandırma önerileri); mevcut Rayon manifest uyarısı sürüyor. Yeni AI çağrısı, imzalı dağıtım, hosted CI, fiziksel ekran veya diğer OS doğrulaması yapılmadı; AI prompt edit composer, Library kataloğu, Export ve Revision rollback kapsam dışı.

[Phase Specification](../spec.md)
