# 03 — Approve an Independent Variant as a Separate Asset

**What to build:** Ayrı poz veya farklı kullanılacak renk varyantı, kaynakla soy ilişkisini koruyarak kendi Asset kimliğini kazanır.

**Blocked by:**

- [13.01 Approve a New Asset](01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [06.03 Generate a Candidate from a Reference](../../06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.

**Status:** completed — local technical acceptance verified (10 Dec 2026)

- [x] Poz veya renk varyantının onayı kaynağından türetilmiş ayrı Asset oluşturur.
- [x] Ayşe dört üretim adayını hedef ölçüde karşılaştırır, şövalyeyi onaylar ve bu Revision’ı referans olarak seçip yeni bir poz üretir. Poz onaylandığında ayrı Asset oluşur ve şövalyenin ilk Revision’ı korunur.

## Teslim ve kabul kanıtı — 10 Aralık 2026

- Açık referanslı üretim, Job'un kayıtlı `referenceRevisionId` seçiminden bağımsız Variant amacını taşır; yalnız Style Profile referansı bu amacı varsaymaz. Composer ve ortak Review/Editor onay yüzeyi **Approve separate Asset** eylemini, kaynak Revision kimliğini ve ayrı Asset sonucunu açıkça gösterir. Aynı Asset'e Revision eklenmeyeceği belirtilir; onaylanmamış aday kendiliğinden onaylanmaz.
- 13.01'in mevcut Rust `assets::approve` yolu ayrı Asset/Revision kimliklerini atomik olarak yayımlar. Referans kimliği renderer'dan onay girdisine eklenmez: gerçek soy bağı seçilmiş Candidate'ın Generation Record'undaki Job/Slot/Attempt ve Reference kanıtından gelir. Onay kaydı Candidate'a bağlanır; Source, kaynak Asset/Revision, diğer Candidate'lar ve Job durumları değişmez. Yeni transport sözleşmesi veya bağımlılık eklenmedi.
- Rust `reference_generation::fresh_revision_can_be_referenced_and_its_pose_approved_as_an_independent_asset`: dört Candidate'ın 32×32 önizlemesi, ilk onay, aynı açık Project'te yeni Revision'ın exact PNG byte'larıyla referans alınması, gerçek fake-provider Attempt ve referans kaydı, ayrı Asset/Revision, RGBA karşılaştırması, idempotent approval, iki onaylı kimliğin tekrar açılması ve özgün Revision/Record byte'larının korunması sınandı.
- RTL testi ayrı onay diyalogunu ve explicit eylemden sonra exact mevcut onay girdisinin iletildiğini sınar. Gizli paketli Electron testi dört farklı review fixture'ını karşılaştırıp seçili Candidate'ı onaylar, yeni onaylanmış Revision'ı kapanış olmadan seçer, provider'a exact PNG gönderimini ve SHA-256'ya bağlı referans geçmişini doğrular, yeni Candidate'ı ayrıca onaylar. İki farklı Asset/Revision, onaylanmış exact 32×32 PNG, değişmeyen özgün Revision/Record ve sabit provider çağrı sayısı doğrulandı.

**Doğrulama:** macOS arm64: `bun run verify` (170 Vitest, 25 report testi, Rust fmt/Clippy/workspace testleri), `bun run package:smoke`, `bun run test:packaged apps/desktop/tests/generation-jobs.e2e.test.ts` (2/2), `bun run knip` geçti. Rust'taki mevcut kullanılmayan Rayon manifest uyarısı ve Knip yapılandırma önerileri değişmedi. Kabul kutuları yerel teknik iş akışına dayanır; gerçek AI çağrısı yapılmadı, yeni pozun semantik/görsel ürün sahibi kabulü verilmedi. Hosted CI, fiziksel ekran, imzalı dağıtım ve diğer OS'ler denenmedi. Yerel renk araçları, Correction, Library ve Export bu ticket'ın kapsamında uygulanmadı.

## İkinci review düzeltmeleri

- **Edit locally** ile grid paleti uygulanan yerel renk varyantı, onay diyalogunda **Approve separate Asset** ile kendi Asset kimliğini alır; kaynak Revision etkin kalır. Palette Lock ve tam sayı ölçekleme sonuçları da arayüzden onaylanabilir. Core entegrasyon ve RTL testleri ayrı Asset seçimini sınar. Piksel bazlı renk eşleme [15.02](../../15-palette-color-tools/tickets/02-create-a-local-color-variant.md) kapsamındadır.

**Doğrulama (macOS arm64):** `bun run verify`, `bun run package:smoke`, gizli paketli correction, generation-jobs, pixel-grid, png-import, project-reopen ve smoke testleri (7 geçti, 1 dev-only atlandı), `bun run knip` geçti.

[Phase Specification](../spec.md)
