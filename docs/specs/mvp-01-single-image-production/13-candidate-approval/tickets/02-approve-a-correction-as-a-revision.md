# 02 — Approve a Correction as a Revision

**What to build:** Mevcut kimliğe ait düzeltme adayı onaylanınca yeni değişmez Revision etkinleşir; başarısız kayıt veya onay bekleyen aday etkin durumu değiştirmez.

**Blocked by:**

- [13.01 Approve a New Asset](01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — onaylı kaynaktan açılan adayın yerel grid düzeltmesi.

**Status:** partially completed — turn tamamlanamadı düzeltmesi yalnız core'da doğrulandı

- [x] Mevcut asset için hazırlanan adayın onayı aynı Asset'e yeni revizyon ekler, öncekini değiştirmez.
- [x] Yeni şövalye onayı ilk Revision’ı oluşturur. İlk onaydan sonra bu Revision’dan açılan yerel düzeltme adayında grid düzeltilir. Bu ikinci aday onaylandığında aynı Asset’e yeni Revision eklenir. Başarısız kayıt ve onaysız değişiklik aktif revizyonu veya kaynakları değiştirmez.
- [ ] Doğrulanmış aday/turn tamamlanamadı durumunda düzeltme onayı yeni Revision oluşturabilir; gerçek Attempt sonucu değişmez, önceki Revision korunur.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- Onaylı Revision, önceki exact PNG önizlemesi ve ölçüleri ile **Edit locally** üzerinden mevcut grid editörüne açılır. Grid Apply, değişmez Source üzerinden yeniden hazırlanan ayrı ve onay bekleyen Candidate kaydeder. Ortak onay diyalogu önceki Revision ile yeni sonucu yan yana gösterir; **Approve new Revision** aynı Asset kimliğini korur. Cancel, kayıt hatası ve onaysız Candidate aktif Revision'ı değiştirmez.
- `assets.approve` için isteğe bağlı `correctionParent`, parent Asset/Revision/Source kimliği ve SHA-256 taşır. Rust çekirdeği bu kimliği doğrulanmış yerel grid lineage'ına veya gerçek Candidate referansına bağlar; yalnız aktif parent için yeni Revision oluşturur. Yeni Revision'ın değişmez PNG ve kaydı, parent bağlantısıyla aynı atomik dizin yayımında görünür. Aktif Revision bu zincirin ucundan türetilir, ayrı ve yarım güncellenebilir bir pointer yazılmaz. `projects.current` ve yeniden açılış aynı aktifliği hesaplar. Aynı exact isteğin tekrarı aynı kaydı döndürür; artık aktif olmayan parent'tan başka bir Candidate'ın onayı reddedilir. 13.01'in yeni Asset ve 13.03'ün ayrı Variant davranışları korunur.
- Rust entegrasyon testleri 32×32 ilk Revision'dan 64×64 elle grid ayarlı Candidate'a geçişi, decode edilmiş RGBA eşitliğini, başarısız kayıt ve stale parent reddini, değişmez önceki PNG/Record ve Source byte'larını, yeniden açılışı ve idempotent onayı sınadı. Gerçek fake-provider Attempt'ı **Candidate / turn incomplete** olan bir sonuç açık correction parent ile yeni Revision olarak onaylandı; Job/Attempt sonucu, Source ve önceki Revision değiştirilmedi. Ortak TS/Rust fixture, correction intent, hata kodu ve aktif/önceki Revision kayıtlarını doğruladı.
- RTL ortak onay yüzeyinde correction önizlemesini, incomplete-turn uyarısını, exact isteği ve kayıt hatasını; gizli paketli Electron testi yerel grid Apply, Cancel, yazma izni hatası, Retry, aynı Asset'in yeni aktif ve önceki Revision görüntülerini ve offline yeniden açılışı doğruladı.

**Doğrulama (13.03 entegrasyonuyla birleştirilmiş macOS arm64):** `bun run verify` (172 Vitest, 25 report testi, Rust fmt/Clippy/workspace testleri), `bun run package:smoke`, gizli paketli correction, generation-jobs ve smoke testleri (4 geçti, 1 dev-only atlandı) geçti. Grid regresyonunun ilk geniş paket koşusunda canvas draw-count assertion'ı başarısız oldu; son birleşik pakette izole `pixel-grid.e2e.test.ts` tekrar koşusu (1/1) geçti. `bun run knip` correction dalında geçti (mevcut yapılandırma önerileri); mevcut Rayon manifest uyarısı sürüyor. Yeni AI çağrısı, imzalı dağıtım, hosted CI, fiziksel ekran veya diğer OS doğrulaması yapılmadı; AI prompt edit composer, Library kataloğu, Export ve Revision rollback kapsam dışı.

## Review düzeltmeleri — 10 Aralık 2026

- **Edit locally** onaylı PNG'yi 1:1 başlangıç görünümünde, değişmez Source'u ayrı grid overlay'de gösterir. Rust, doğrudan hazırlanan Revision veya onaylanan kayıtlı grid Candidate'ın tarifini ve palette snapshot'ını çözer; TanStack Form/Store hedef ölçü, manuel pitch/phase, pad/crop, Palette Lock ve alpha threshold değerlerini geri yükler. Değişmeyen tarif, kayıtlı algoritma sürümünü ve tam onaylı PNG'yi koruyarak ayrı Candidate kaydeder; değişen tarif Source üzerinden hazırlanır.
- Tek etkin Revision, fork/cycle ve Asset kimliği kuralları `assets` sınırında türetilir; storage yalnız kayıt/PNG doğrulaması ve atomik yayım yapar. Yeni onay dizini `assets/revision-<result-id>/` adıyla yayınlanır: içerideki kayıt kaybolursa onay dizini artık Candidate sanılmaz. Açık oturumda daha önce onaylandığı bilinen kimlikler de eksik dizini saptamak için korunur; etkinlik pointer'ı değildir. Eksik ilgisiz Candidate PNG'si geçerli Revision'ları gizlemez. Bozuk veya eksik onay kaydı/PNG'si `projects.current` için `RECORD_INVALID` verir; eski etkin durum gösterilmez ve eski parent ile tekrar onay yapılamaz. Renderer Retry/Close sunar. **Güncel kural (17 Aralık 2026):** Bozuk onay kaydı projeyi artık kapatmaz. Project açılır, hasarlı kayıtlar listelenir ve yalnız etkilenen Asset’in Revision’ları kullanılamaz. Eski Revision tahminle etkinleştirilmez. [Hasarlı kayıtlarla açılış](../../../../tech-stack.md#hasarli-kayitlarla-acilis)
- Rust entegrasyon testleri doğrudan hazırlanmış ve kayıtlı grid Candidate onaylarından açılan editörü, non-default manual/fit/palette/alpha tarifini, değişmeyen RGBA'yı ve onay kaydı/PNG/dizin kaybında fail-closed davranışını doğrular. Ortak TS/Rust fixture ve oRPC testleri başlangıç tarifi ile typed current hata sözleşmesini; RTL başarısız refresh sonrası eski Project durumunun görünmediğini doğrular. Gizli paketli correction senaryosu non-default tarifli onaylı görüntünün 1:1 RGBA'sını, ayarlara dokunmadan üretilen exact PNG'yi ve ardından değişen ölçüde correction onayını doğrular. Önceki kabul kutuları değişmedi. Kapalı projeden tüm bir Revision dizininin dışarıdan silinmesi için ayrı yedek/manifest günlüğü bu fazda yoktur; geçerli eski kayıtlar biçimini korur.

**Review doğrulaması:** `bun run verify` (174 Vitest, 25 report testi, Rust fmt/Clippy/workspace), `bun run package:smoke`, gizli `bun run test:packaged apps/desktop/tests/correction-approval.e2e.test.ts apps/desktop/tests/generation-jobs.e2e.test.ts apps/desktop/tests/pixel-grid.e2e.test.ts apps/desktop/tests/png-import.e2e.test.ts apps/desktop/tests/project-reopen.e2e.test.ts apps/desktop/tests/smoke.e2e.test.ts` (7 geçti, 1 dev-only atlandı), `bun run knip` ve `actionlint .github/workflows/ci.yml` geçti. Mevcut Rayon uyarısı ve Knip yapılandırma önerileri değişmedi.

## İkinci review düzeltmeleri

- Turn tamamlanamadı kriteri açık: core correction parent ile onaylar, fakat arayüzde turn taşıyan düzeltme adayı yoktur. Referanslı AI adayı 13.03 gereği bağımsız Variant'tır; AI düzeltmesi [19.01](../../19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) ile gelir.
- Onaylı Revision'dan açılan grid düzeltmesi ve onun tam sayı ölçeklenmiş sonucu yeni Revision ya da ayrı Asset olarak onaylanabilir. Onay kanıtı olmayan bozuk bir kayıt açık Project'in onaylı Revision'larını gizlemez.

**Doğrulama (macOS arm64):** `bun run verify`, `bun run package:smoke`, gizli paketli correction, generation-jobs, pixel-grid, png-import, project-reopen ve smoke testleri (7 geçti, 1 dev-only atlandı), `bun run knip` geçti.

[Phase Specification](../spec.md)
