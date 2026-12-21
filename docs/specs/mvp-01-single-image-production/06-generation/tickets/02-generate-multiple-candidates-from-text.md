# 02 — Generate Multiple Candidates from Text

**What to build:** Ayşe şövalye, sandık veya iksir tarif eder; pixel art/HD seçimi, hedef ölçü ve aday sayısı Generation Job girdilerine ayrıştırılır.

**Blocked by:**

- [06.01 List Supported Generation Controls](01-list-supported-generation-controls.md) — oturum için sunulabilen üretim kontrolleri.
- [05.01 Track Queue and Candidate Slot Progress](../../05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** completed — local real Codex acceptance verified

- [x] Tarif, hedef ölçü, grid ve sanat türüyle istenen aday sayısı karşılanır; dört aday ayrı sağlayıcı istekleriyle üretilebilir.
- [x] Her adayın Source’u ve üretimi açıklayan sürümlü Generation Record proje klasöründe saklanır. Kayıttan prompt, ayarlar, kullanılan referans ve Generation Attempt bulunabilir.
- [x] Yaratık ve NPC tarifleri de bağımsız Candidate üretir. Gerçek Codex çıktısının Source ve Generation Record kimlikleri aynı iş günlüğündeki aday sırası ve denemeyle eşleşir.
- [x] Araç önceden sorgulanamıyorsa gerçek Codex yolunda sabit bir tarifle ilk iş çalıştırılır. Gözlenen sonuç bağlantı ekranındaki araç durumuna yansır.
- [x] Dört aday ayrı App-server turn’leriyle izlenir; gerçek PNG ve turn durumu ayrı kaydedilir.

## Yerel uygulama ve doğrulama (7 Aralık 2026)

- Generation Composer, TanStack Form ve ortak UI primitive'leri ile art type (Pixel art/HD), Target Size (W×H; HD'de Source size), pixel grid (auto/none), saydamlık isteği ve 1–4 Candidate Slot girdisini alır. HD seçimi pixel grid'i sıfırlar. Yerel hazırlık henüz çalıştırılmaz; Source çözünürlüğü veya saydam çıktı vaat edilmez.
- Mevcut oRPC/Zod/MessagePort sözleşmesi ve ince native binding kullanılır. Rust `GenerationSettings` girdi uygunluğunun, Job snapshot ve Attempt girdisinin sahibidir. Bir Request ID yalnız tüm kanonik girdi aynıysa yeniden kullanılır; hem journal'da kaydı bulma hem de eşzamanlı INSERT çatışması aynı girdi kontrolüne tabidir. Önceki snapshot'lar `settings: null` olarak okunur; bilinmeyen ayarlar uydurulmaz, önceki prompt ile retry korunur.
- App-server'a her Slot için ayrı thread/turn ile tek text input gönderilir. Art type ve saydamlık isteği prompt metnindedir. [#133](https://github.com/UnderprotectionDev/game-art/issues/133) ile Pixel art prompt'una mantıksal Target Size ve okunabilirlik yönü de eklenir. Grid yerel hazırlama ayarıdır. Native quality/size/mask/partial/seed gönderilmez. 17. fazın v1 Generation Record'unda `requestedSettings`, fiilen gönderilen `sentSettings.prompt`, doğrulanmamış/desteksiz `actualSettings` (null), gerçek PNG ölçüsü/alfa/hash, hedef ölçü, job/slot/attempt/thread/turn/tool kimlikleri ve bağımsız terminal durumu saklanır. Text only'de gönderilen referans listesi boştur; araç açıkça boş `inputImages` bildirdiyse kullanılan referanslar boş, metadata yok veya eşleşemiyorsa null'dır. 06.03, aynı Attempt ve korelasyonlu image event seam'inde tek onaylı Revision girdisini ve doğrulanmış referans kullanımını genişletebilir.
- Rust entegrasyon testi, sahte sağlayıcıyla dört şövalye Candidate'ı ve ayrı HD yaratık/NPC işleri için altı farklı Source/Result/Turn ID, değişmez PNG ölçüsü, saklanan ayarlar, gönderilen prompt ve tekrar açılışı doğrular. Paketli Electron sahte App-server testi dört ayrı wire turn'ü, native parametre içermeyen tam turn girdisini, ilk işte bağlantı durumu güncellemesini, üç başarılı kayıt + başarısız Slot ve tek Slot retry'ını sınar. Paylaşılan TS/Rust örnekleri ve RTL form testi geçersiz kombinasyonları, Request ID ve eski snapshot davranışını kapsar.
- Doğrulama: kilitli Bun kurulumu, `bun run verify` (87 Vitest, 25 rapor testi, tüm Rust workspace; gerçek üretim testleri ignored), `bun run package:smoke`, `bun run test:packaged` (9/9, 1 dev-only atlandı), `bun run test:electron` (10/10), `bun run knip` geçti. Hosted CI ve imzalı dağıtım yapılmadı.
- Gerçek Codex kotası bu yerel uygulamada kullanılmadı. Gerçek kabul için açık opt-in ve seçilen CLI ile `GAC_TEST_REAL_GENERATION=1 GAC_TEST_CODEX=/absolute/path/to/codex cargo test -p gameartcraft-core --test codex_generation real_codex_four_candidates -- --ignored --exact --nocapture` çalıştırılabilir. `real_codex_creature` ve `real_codex_npc` ayrı opt-in testlerdir. Testler kanıt klasörünü (Project ve SQLite journal) korur, PNG/terminal ve kimlikleri karşılaştırır; yalnız gerçek çalıştırmadan sonra kalan kutular kapatılabilir.

## Entegrasyon kabulü (7 Aralık 2026)

- `e32ea8d`, macOS arm64 / Codex CLI 0.172.0: opt-in `real_codex_four_candidates` (170,12 sn), `real_codex_creature` (40,04 sn) ve `real_codex_npc` (45,87 sn) geçti. Altı ayrı turn, altı Source/Result/Attempt, doğrulanmış PNG'ler, tamamlanan turn'ler ve eşleşen kayıt/hash'ler; ilk işte aynı bağlantı tanısı Unknown → Verified. Dört şövalyenin Target Size'ı 32×32, gerçek Source ölçüleri 1312×1199 ve 1536×1024. Yaratık 1199×1312, NPC 1024×1536; her ikisi bağımsız Candidate.
- Son entegrasyon paketi `0d40b90` ile (gerçek quota çağrısı tekrarlanmadan) üç taşınabilir proje ve journal yeniden açıldı; UI'da 4/4, 1/1, 1/1 başarılı Candidate ile gerçek PNG önizlemeleri doğrulandı. Ayrı gerçek paketli 06.03 ilk iş denemesi bağlantı ekranında araç durumunun Unknown → Verified geçişini doğruladı; metin üretiminin paketli sahte sağlayıcı regresyonu da geçti.
- Son entegrasyonda `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (9 geçti, 1 dev-only atlandı), `bun run test:electron` (10 geçti), `bun run knip`, `bun run workflow:lint` geçti. Hosted CI ve imzalı dağıtım yapılmadı.

**Pixel art hedef doğrulaması:** Yeni üretim ve AI Edit işleri, yerel grid’in desteklediği 1–128 piksel kenar aralığını form, sözleşme ve Rust iş kabulünde kullanır. Önceden kaydedilmiş daha büyük işler okunur. Bu işler için kaynak önizlemesi kullanılabilir ve hazırlama sınırı inceleme ekranında belirtilir.

## #133 kabulü (21 Aralık 2026)

- [x] Mantıksal ölçü ve okunabilirlik yönü ürün kararlarına ve 06 spec'ine işlendi.
- [x] Rust üretim testi, seçilen mantıksal ölçüyü ve sprite yönünü Generation Record'da doğruladı. Paketli Electron, 32×32 metin ve 24×40 referanslı üretimde sağlayıcı prompt'unu ve Generation Record'u karşılaştırdı.
- [x] 16×16 NPC örneğinde iki incelemenin ortak 1:1 okunabilirlik sonucu 0/4'ten 1/4'e çıktı. İlk prompt'un 32×32 şövalye ve 16×16 NPC sonuçları da kayda alındı. [Karşılaştırma](../../12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md#133-ile-tekrar-kalibrasyon-21-aralık-2026)
- [x] 12.03 ölçümü yeni Codex Source'larıyla tekrarlandı. [Grid ve önizleme sonuçları](../../12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md#133-ile-tekrar-kalibrasyon-21-aralık-2026)

[Phase Specification](../spec.md)
