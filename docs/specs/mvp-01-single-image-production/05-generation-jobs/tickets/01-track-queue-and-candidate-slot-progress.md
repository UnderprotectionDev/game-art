# 01 — Track Queue and Candidate Slot Progress

**What to build:** Generation Job başlatılırken istenen aday sayısına göre Candidate Slot oluşturulur, her slotun ilerlemesi diğerlerinden bağımsızdır.

**Blocked by:**

- [04.02 Enforce Single-Writer Ownership](../../04-projects/tickets/02-enforce-single-writer-ownership.md) — tek yazma sahipliği ve güvenli devir.
- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** completed — kabul kriterleri sahte sağlayıcıyla doğrulandı, gerçek sağlayıcı kabulü 06.02’de (24 Aralık 2026)

- [x] Kalıcı iş kimliği, ilerleme ve aday sıraları görünür; aynı istek kimliği yalnız bir iş oluşturur.
- [x] İlk süreçte bir aday sırası için istek sürerken ikinci süreç aynı projede yazmayı dener. İş günlüğü ve sağlayıcının aldığı istekler karşılaştırılır. İkinci süreç yeni bir deneme veya ikinci bir AI isteği oluşturamaz.
- [x] Araç durumu önceden sorgulanamıyorsa sahte sağlayıcıyla ilk işin başarı ve araç hatası sonuçları denenir. Bağlantı ekranı sonucu yansıtır. Gerçek sağlayıcıyla aynı davranış 06.02’de doğrulanır.
- [x] Gerçek araç tamamlanma olayı PNG doğrulamasından sonra aday artifact’ını hazır gösterir; turn tamamlanmadan iş tam başarı sayılmaz.
- [x] Farklı veya yinelenen thread/turn/imageGeneration bildirimi yalnız doğru denemeye bağlanır; aynı artifact için ikinci Candidate ya da yeni iş oluşmaz.
- [x] Turn completed ancak görüntü hatalı/eksik olduğunda başarı gösterilmez; gerçek araç PNG’si ile terminal olay ayrı ayrı doğrulanır.
- [x] Sahte sağlayıcıyla PNG hazır/turn bekleniyor, PNG + terminal başarı, PNG mevcut/terminal hata, terminal başarı/PNG yok, kesin başarısız ve sonucu belirsiz durumları ayrı gösterilir. PNG mevcutken onay mümkün; iş sonucu yanlış başarıya dönüşmez.

**Kanıt sınırı (7 Aralık 2026 review):** “Gerçek araç tamamlanma olayı” kutusu sahte App-server olaylarıyla doğrulandı; gerçek sağlayıcı kabulü 06.02’dedir.

## Son kabul kutusunun kanıtı (24 Aralık 2026)

Onay eylemi 13. fazla geldi. Aşağıdaki testler `b305a0dd` üzerinde çalıştırıldı ve geçti.

| Durum | Test |
| --- | --- |
| PNG hazır, turn bekleniyor | [`generation_jobs.rs`](../../../../../crates/core/tests/generation_jobs.rs) `verified_artifact_is_available_before_terminal_and_survives_terminal_failure`. Arayüzde “Checked · Still open” gösterimi: [`job-queue.test.tsx`](../../../../../apps/desktop/tests/job-queue.test.tsx), [`job-cancellation.e2e.test.ts`](../../../../../apps/desktop/tests/job-cancellation.e2e.test.ts) |
| PNG ve başarılı terminal, terminal başarı ama PNG yok veya bozuk, sonucu belirsiz | `generation_jobs.rs` `successful_terminal_does_not_rescue_missing_or_invalid_png_and_unknown_stays_distinct` |
| Arayüzde başarılı, turn tamamlanamadı, PNG eksik, kesin başarısız ve belirsiz | `job-queue.test.tsx` `shows %s independently of the artifact (%s)` |
| PNG mevcutken onay, iş sonucu değişmez | `verified_artifact_is_available_before_terminal_and_survives_terminal_failure` ve `verified_referenced_candidate_can_be_approved_as_correction_after_incomplete_turn` onaydan önce ve sonra aynı iş listesini görür. Onay diyaloğu: [`candidate-approval.test.tsx`](../../../../../apps/desktop/tests/candidate-approval.test.tsx) |

Onay testleri turn başarısız bittikten sonra çalışır. Turn hâlâ sürerken verilen onayın ayrı bir testi yoktur.

## Yerel uygulama ve doğrulama (5 Aralık 2026, macOS arm64)

- Rust `jobs::Jobs` tek FIFO yürütücü ve Candidate Slot başına Generation Attempt sahibi. `storage/job_journal` cihazdaki ayrı SQLite v2 dosyasında proje kimliği/canonical klasör ve request ID ile tek Job kaydeder; deneme niyeti sağlayıcı gönderiminden önce yazılır. Aynı ID yeniden çağrıldığında mevcut Job döner, yeniden AI isteği açılmaz. Proje dizinindeki mevcut OS yazma kilidi queued/running işi boyunca aynı sahiplik handle'ında tutulur. Bağımsız iki Rust süreciyle ilk deneme sürerken Project Close sonrasında bile ikinci Open ve Start engellendi; tek Job/Attempt ve sağlayıcı kayıt dosyasında tek istek görüldü, ilk iş sonlanınca açılış gerçekleşti.
- App-server `thread/start`, `turn/start`, `item/started`, `item/completed` (yalnız tamamlanmış imageGeneration, eşleşen thread/turn/tool ve beklenen PNG yolu) ve ayrı `turn/completed` olaylarını kullanır. 0.174.0 yerel şema üreticisi ve [yol sözleşmesinin resmi kaynak kodu](https://github.com/openai/codex/blob/rust-v0.174.0/codex-rs/ext/image-generation/src/artifact.rs) kontrol edildi. Sahte provider fixture'ında farklı thread, turn, tool ve yinelenen olaylar ikinci Candidate oluşturmadı. Geçici kopya decode, gerçek ölçü/alfa ve SHA-256 doğrulamasından sonra proje içi atomik directory rename ile Source ve v1 Generation Record yayınlanır; sağlayıcı özgün dosyası değişmez. Başarılı terminal ayrı tutulur; bozuk/eksik PNG hiçbir zaman başarı değildir.
- Fake App-server ile araç doğrulanmış PNG sonucu ve turn'de açık araç yokluğu sonucu aynı tanı kimliğinde AI Connection'a yansıdı; önceki tanıdan/başka hesaptan gelen olay yeni tanıyı doğrulamaz. Gerçek sağlayıcıdaki araç yokluğu hata eşlemesi burada yalnız sentetik açık terminal hata fixture'ına dayanır; 06.02'de gerçek kabul gerekir. Gerçek AI turn veya dağıtım yapılmadı.
- Rust entegrasyon testleri ve RTL, doğrulanmış PNG/turn bekleniyor, PNG + başarılı terminal, PNG + başarısız terminal, terminal başarı/PNG eksik veya bozuk, kesin hata ve belirsiz sonuçları ayrı sınar. Kullanıcıya doğrulanmış Candidate küçük gerçek PNG önizlemesi ve ölçüleri ile gösterilir; Source ve pending approval kaydı terminalden bağımsızdır. **Son kabul kutusu açık:** gerçek Asset/Revision yaratma/onay eylemi 13 kapsamında henüz yok; mevcut Candidate'nin terminalden bağımsız onayının kullanıcı tarafından yapılabildiği uçtan uca doğrulanmadı.
- Doğrulama: `bun run verify` (Vitest 68/68, rapor testleri 25/25 ve Rust workspace testleri başarılı; 2 gerçek-provider testi ignored), `bun run package:smoke`, `bun run test:packaged` (8 geçti, dev-only test atlandı), `bun run test:electron` (9/9), `bun run knip` ve `bun run workflow:lint` geçti. Yeni `ci.yml / job-recovery` ve migration sözleşme kontrolü bağlandı; hosted CI çalıştırılmadı.
- **Güncel durum (24 Aralık 2026):** Yukarıdaki son kabul kutusu artık kapalıdır. İş günlüğü v4 sürümündedir. [Şema geçişleri](../../../../tech-stack.md)
- Devreye alınan seams: `Jobs::start_with_provider`, `GenerationProvider::generate`, `CandidateSlot.attempts`, `ProviderTiming`, ayrı `TerminalOutcome::UsageLimit`, tek kuyruk ve deterministik attempt artifact dizini. Retry (05.02), kullanıcı iptali/çöküşte yeniden uzlaştırma ve sahte saatle sonlu grace/interrupt/kapanış kanıtı (05.03), kalıcı limit bloğu/reset politikası (05.04) entegrasyonda tamamlandı. PNG öncesi genel timeout 10 dk geçici değerdir, gerçek üretim ölçümü yapılmadı.

## Entegrasyon inceleme düzeltmeleri

- `StartJob` Project ID taşır; eski Project'e ait gecikmiş komut açık başka Project'e gönderilemez. Rust/TS sözleşmesi eksik ID'yi reddeder; v1 → v2 journal migration mevcut Job/Slot/Request kimliklerini korur ve Project ID'yi scope sütunundan ekler.
- Sahte App-server protokol testinde `item/started` bildirimindeki tamamlanmış status PNG olarak kabul edilmez. Korelasyonlu JSON-RPC geçersiz istek/metot/parametre reddi kesin başarısızlık; iç hata veya bağlantı kesilmesi belirsiz sonuç olarak korunur. Generation ve kota I/O aynı uzun ömürlü Tokio runtime'ını kullanır. Gerçek AI sonucu veya Approval kabulü değildir.

Son entegrasyon doğrulaması: [05.03 doğrulama kaydı](03-handle-cancellation-shutdown-and-logging.md#entegrasyon-inceleme-düzeltmeleri).

**Entegrasyon teslim doğrulaması (macOS arm64, `db83373`):** Review düzeltmeleriyle aynı kod üzerinde `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (9 geçti, 1 dev-only atlandı), `bun run test:electron` (10/10), `bun run knip` ve `bun run workflow:lint` geçti. Hosted CI veya gerçek AI çağrısı yapılmadı. Son kabul kutusu o tarihte 13. fazdaki Candidate Approval entegrasyonunu bekliyordu; gerçek sağlayıcı kabulü 06.02’ye aittir.

**Kullanıcı geri bildirimi ve düzeltme (5 Aralık 2026):** Gerçek yerel oturumda dört Candidate Slot ilk gönderim kurulmadan başarısız olmuştu. Salt-okunur App-server tanı sorgusunda `account/updated` bildiriminin `workspaceRoutingReady` nedeni ile geldiği gözlendi (sürüm 0.172.0). Sabitlenmiş AccountUpdatedNotification şeması bu nedeni aynı kimliği doğrulanmış sahibin routing keşfinin tamamlanması olarak tanımlar; artık bu kesin ChatGPT bildirimi hesap değişikliği sayılmıyor. Bilinmeyen neden veya başka auth modu hâlâ bağlantıyı geçersiz kılar; mevcut account kimliği eşlemesi değişmedi. Gerçek olayla aynı fixture düzeltme öncesinde dört Failed, sonrasında dört Succeeded ve dört gönderim verdi; kota preflight senaryoları ve paketlenmiş Electron aynı bildirimi içeren fixture ile geçti. Gerçek AI turn tekrar çağrılmadı; üretim ve onay kabulü açık kaldı.

[Phase Specification](../spec.md)
