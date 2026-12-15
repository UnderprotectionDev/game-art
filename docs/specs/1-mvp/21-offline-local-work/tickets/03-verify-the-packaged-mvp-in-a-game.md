# 03 — Verify the Packaged MVP in a Game

**What to build:** MVP 2’ye geçmeden önce paketlenmiş uygulamada [MVP Acceptance Scenario](../../../../prd/1-mvp.md#senaryo) baştan sona yürütülür. Bağlantı açıkken şövalye prompt ile düzenlenir, yerel araçlarla tamamlanıp onaylanır ve oyunda 64×64 şeffaf PNG olarak açılır. Stil kapalı HD örneği kendi hedef ölçüsünde teslim edilir. Ardından bağlantı kesilir ve çevrimdışı yerel akış aynı projede sınanır. Başarı ölçütleri ölçülüp kaydedilir ama geçme şartı değildir. Çıktı, MVP 2’ye geçiş kararı kaydıdır.

**Blocked by:**

- [21.01 Complete the Local Workflow Offline](01-complete-the-local-workflow-offline.md) — çevrimdışı açma, düzenleme, onay ve teslim yolu.
- [21.02 Identify AI Operations That Require a Connection](02-identify-ai-operations-that-require-a-connection.md) — bağlantısız durumda AI ve yerel işlemlerin ayrımı.
- [20.01 HD Artwork Preparation](../../20-hd-art/tickets/01-hd-artwork-preparation.md) — stil kapalı HD örneğinin şeffaf teslimi.
- [05.02 Retry a Failed Candidate Slot](../../05-generation-jobs/tickets/02-retry-a-failed-candidate-slot.md) — eksik sıraya yeni deneme açma davranışı.
- [05.03 Handle Cancellation, Shutdown, and Logging](../../05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) — kapanıştan sonra uzlaştırılan iş ve çıktı kayıtları.
- [05.04 Stop Submissions at the Usage Limit](../../05-generation-jobs/tickets/04-stop-submissions-at-the-usage-limit.md) — kullanım limitinde korunmuş adaylar ve durmuş gönderim.
- [17.03 Search, Tag, and Filter Assets](../../17-library/tickets/03-search-tag-and-filter-assets.md) — etiketlenmiş ve bulunabilir proje varlıkları.
- [17.04 Inspect Generation Details and Lineage](../../17-library/tickets/04-inspect-generation-details-and-lineage.md) — kaynak ilişkisi ve önceki üretim ayarları.
- [15.01 Remap Colors to a Palette](../../15-palette-color-tools/tickets/01-remap-colors-to-a-palette.md) — palete eşitlenmiş yerel görsel.
- [03.02 Sign In with ChatGPT](../../03-codex-connection/tickets/02-sign-in-with-chatgpt.md) — ChatGPT hesabıyla çalışan giriş akışı.
- [12.02 Adjust an Uncertain Grid Manually](../../12-target-size-candidate-review/tickets/02-adjust-an-uncertain-grid-manually.md) — kabul senaryosunda onay öncesi belirsiz grid’in elle ayarlanması.

**Status:** blocked — yerel paket kanıtı mevcut, bütünleşik MVP kabulü açık (14 Aralık 2026)

- [x] E2E (1. Açılış): Sahte sağlayıcıyla Codex kurulu, protokol uyumlu ve oturum yok durumları sırayla gösterilir; girişten sonra oturum açık ve görsel aracı kullanılabilir görünür.
- [x] E2E (2. Proje): “Ormancı Platformer” projesi seçilen `art` klasöründe oluşturulur.
- [x] E2E (3. Stil): “Alevli” profili 16 renklik kilitli paletle oluşturulur; bir üretim profille, bir üretim stil kapalıyken yapılır ve kapalı üretime profil kuralı veya palet uygulanmaz.
- [x] E2E (4. İlk karakter): 32×32 ve 4 adaylı işte bir aday hata verir, üçü korunur ve yalnız eksik aday yeniden üretilir; “grid belirsiz” adayın piksel ölçüsü elle ayarlanır ve karşılaştırma boyunca yeni AI işi açılmaz.
- [ ] E2E (5. Seçme ve düzeltme): Onayla Asset ve ilk Revision oluşur; “kılıcı mavi yap” düzenlemesi, arka plan kaldırma, grid, 1:1 ölçü, eşiğin geri çekilince kılıç ucunu yeni iş açmadan geri getirmesi, palet eşitleme, silgi ve 64×64 büyütme sonrası onay aynı Asset’e yeni Revision ekler; ilk revizyon ve Source korunur.
- [ ] E2E (6. Referansla üretim): Referansla yeni poz ayrı Asset olarak onaylanır; kırmızı iksirin üç tonu maviye eşlenir, tıpa pikselleri önizlemede görünür ve mavi iksir yeni AI işi açılmadan ayrı Asset ve ayrı PNG olur.
- [ ] E2E (7. Kütüphane): Proje kapatılıp açıldıktan sonra şövalye aranır, etiketle filtrelenir; prompt, ayar ve kaynak görünür, görsel ve üretim kaydı proje klasöründedir.
- [ ] E2E (8. HD): Stil kapalı HD üretimde grid, tam sayı blok ve palet kilidi kendiliğinden uygulanmaz; kaynak ölçüsünde dışa aktarılan PNG’nin ölçüsü ve saydamlığı doğrulanır.
- [x] E2E (9. Dışa aktarım): Şövalye 64×64 şeffaf PNG olarak doğrulanıp dışa aktarılır ve kılıç ucu görünür; sonraki revizyon teslim dosyasını değiştirmez, yeniden dışa aktarma seçilince güncellenir.
- [ ] E2E (10. İçe aktarma ve çevrimdışı): Bağlantı yokken 21.01 akışı aynı projede tamamlanır ve AI işlemleri bağlantı gerektiğini bildirir.
- [ ] Manuel kanıt: Gerçek Codex oturumuyla 4 adaylı üretim, prompt düzenlemesi ve referanslı üretim yürütülür; 64×64 şeffaf şövalye PNG’si bir Godot 4 projesinde saydam zeminle açılır ve kanıt kaydedilir.
- [ ] Manuel kanıt: Developer ID imzalı ve notarize DMG temiz bir macOS hesabında kurulup açılır, gerçek native eklentiyi yükler ve örnek PNG yazar. Windows bir yayımlama taahhüdü değildir.
- [x] PRD 1 “Ek kabul ölçütleri” tablosunun her satırı onu sınayan ticket’ın kanıtına bağlanır; kanıtı olmayan satır açık sorun olarak yazılır.
- [ ] Başarı ölçütleri: PRD 1’deki altı ölçüt yerel iş kayıtları ve gözlemle ölçülüp kaydedilir; bu değerler geçme şartı değildir, hedef değerler ilk denemelerden sonra belirlenir. Aynı işte başarısız aday sırasının yeni Generation Attempt’i yeni ilk iş sayılmaz fakat istek sayısına dahildir; saf yerel içe aktarım AI asset’i sayısına dahil edilmez; sağlayıcı bekleme süresi etkin yerel düzeltme süresine girmez; boş ölçüm kümesinde oran raporlanmaz.
- [x] MVP 2’ye geçiş kararı geçildi/geçilemedi sonucu, E2E ve manuel kanıtların bağlantıları ve açık sorunlarla kaydedilir.
- [ ] Klasör açma, aday seçme ve işi iptal etme yalnız klavyeyle tamamlanır. UI değişikliklerinde ci.yml / accessibility odak ve klavye davranışını denetler.
- [ ] Gerçek izinli App-server oturumunda kurulum/protokol ve hesap türü tanısı, dört ayrı Candidate Slot, tek referans ve prompt edit gerçek item/turn olayları üzerinden gözlenir. Görsel araç final PNG dosya SHA/ölçüsü doğrulanır; native kalite/size/mask/partial/seed kullanılabilir gösterilmez ve gönderilmez. Gerçek kullanım kotası yapay hata üretmek için tüketilmez.
- [x] Paketlenmiş uygulamada sahte sağlayıcıyla PNG hazır ancak terminal olay gelmeyen senaryo, bozuk PNG ve yinelenmiş bildirim sınanır. Korunan artifact hash’i yeniden açınca aynı; başarısız/sonucu belirsiz deneme otomatik gönderilmez, yanlış tam başarı görünmez.
- [ ] Yerel 16×16, 32×32, 64×64 ve 128×128 PNG hedefleri ile HD 2048×2048/3840×2160 ölçüleri kaynak ölçüsünden bağımsız doğrulanır. Hedef pixel art oranı/grid/palet ve alfa elle onaylanır; HD’de grid/palet uygulanmaz.
- [ ] Kayıtlı iksir kaynağı, aynı seçim/maske, açık renk eşlemesi ve algoritma sürümü ile bağlantısız iki seed’siz işlem eşit RGBA verir; seçim dışı ve alfa korunur, AI çağrısı yoktur. Ayrı isteğe bağlı malzeme varyasyonu örneğinde aynı seed tekrarı eşit RGBA verir; farklı seed kaynağı değiştirmez.
- [x] Godot PNG açma testinde o gün projeye uygun kararlı Godot 4 sürümü seçilip tam sürüm ve import sonucu kaydedilir; bütün Godot 4 sürümleri destekleniyor iddiası yoktur.

## MVP 2 geçiş kararı · 14 Aralık 2026

**Geçilemedi.** Gerçek sağlayıcı kabulü, temiz macOS hesabında imzalı ve notarize DMG, aynı proje üzerinde on adımın yürütüldüğü E2E ve sahada başarı ölçümü açık. Kayıtlı onay yerel geliştirmeyi kapsıyor. Dağıtım ve gerçek paket kabulü açık kararlarda izleniyor. [Kullanım izni](../../../../references/ai-access-validation.md#kullanım-izni) · [Açık kararlar](../../../../prd/open-decisions.md#teknik).

**Erişilebilirlik.** Yerel Electron koşuları klavye ve Axe kontrollerini çalıştırır. `ci.yml` içinde ayrı `accessibility` işi tanımlı olmadığı için bu CI kabulü açık. [Yerel klavye kanıtı](../../../../../apps/desktop/tests/project-reopen.e2e.test.ts) · [Mevcut CI akışı](../../../../../.github/workflows/ci.yml).

**Yerel paket kanıtı.** `8071a85f` üzerinde macOS 26.2 arm64 imzasız Electron paketinde sahte sağlayıcıyla dört slot, açık yeniden deneme, belirsiz grid ayarı, AI Edit, referans, stil açma/kapatma ve 4K HD teslimi sınandı. Proje açma, aday kartı seçme ve iş iptalinin klavye kontrolleri yerel koşularda çalıştı. Sonuçlar bütünleşik E2E senaryosunun açık kalan adımlarını kapatmaz. [Generation Jobs](../../../../../apps/desktop/tests/generation-jobs.e2e.test.ts) · [Project Reopen](../../../../../apps/desktop/tests/project-reopen.e2e.test.ts) · [Cancellation](../../../../../apps/desktop/tests/job-cancellation.e2e.test.ts).

**Teslim kapsamındaki regresyonlar.** Paketli oturum testi, kurulu Codex ve uyumlu protokolden açık oturuma geçişi ve görsel aracı kabiliyetini gösterdi. Paketli üretim senaryosu `art` klasörüne “Ormancı Platformer” manifestini yazdı. Bozuk PNG ve bitmiş turn ayrı gösterildi. Sonucu belirsiz istek yeniden gönderilmedi. Bildirimler yinelendiği halde üç geçerli Source tek kopya olarak kaldı ve proje yeniden açıldığında SHA-256 değerleri eşleşti. Rust entegrasyon testi dört ayrı 16×16, 32×32, 64×64 ve 128×128 teslim dosyasını ölçü ve RGBA örnekleriyle yeniden açtı. [Paketli giriş](../../../../../apps/desktop/tests/codex-login.e2e.test.ts) · [Paketli kurtarma](../../../../../apps/desktop/tests/job-cancellation.e2e.test.ts) · [Piksel teslimi](../../../../../crates/core/tests/pixel_grid.rs).

**Godot yerel denemesi.** `8071a85f` paketinin [PNG Export senaryosunda](../../../../../apps/desktop/tests/png-export.e2e.test.ts) dışa aktarılan 64×64 test şövalyesi `4.8.stable.official.6b1d9928d` arm64 ile geçici bir projeye içe alındı. Headless `Sprite2D` dokusunda alfa ve görünen RGBA pikselleri teslimle eşleşti. Kılıç ucunun opak 2×2 bloğu korundu. PNG SHA-256 `a36d48b4f89322819eec41d053d41754d9d9c124cf48dad34628473addb5c631`. Gerçek Codex oturumundan çıkan şövalyenin oyun içi görsel kabulü ve ekran görüntüsü açık. [Godot 4.8 kararlı sürümü](https://godotengine.org/download/archive/4.8-stable/).

### PRD 1 ek kabul ölçütleri

| Ölçüt | Kanıt | Açık kalan |
| --- | --- | --- |
| Hedef ölçü | [10.02 tam sayı ölçek](../../10-pixel-grid-scaling/tickets/02-scale-by-an-integer-factor.md) · [18.01 PNG doğrulama](../../18-png-export/tickets/01-validate-the-exported-png.md) | |
| Hedef ölçüde aday karşılaştırması | [12.01 hedef önizleme](../../12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) · [12.02 manuel grid](../../12-target-size-candidate-review/tickets/02-adjust-an-uncertain-grid-manually.md) · [Paketli aday onayı](../../../../../apps/desktop/tests/generation-jobs.e2e.test.ts) | 12.02’nin yerel durumu açık. Paketli test manuel grid sonucunu byte düzeyinde onaylıyor. |
| Gerçek boyut | [11.01 düzenlerken 1:1](../../11-real-size-view/tickets/01-view-at-1-1-while-editing.md) · [11.02 dışa aktarımı yeniden açma](../../11-real-size-view/tickets/02-reopen-an-exported-png-at-its-actual-size.md) | Fiziksel Retina ve ekranlar arası kabul |
| Yeniden deneme | [05.02 başarısız slot](../../05-generation-jobs/tickets/02-retry-a-failed-candidate-slot.md) · [05.03 iptal ve kurtarma](../../05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) | Otomatik tekrar izin yolu |
| Asset yaşam döngüsü | [13.01 yeni Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) · [13.02 düzeltme Revision’ı](../../13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) · [13.03 bağımsız Variant](../../13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) | Turn tamamlanmadan düzeltme onayının paket kanıtı ve gerçek AI Edit |
| İçe aktarma ve çevrimdışı | [21.01 yerel akış](01-complete-the-local-workflow-offline.md) · [21.02 AI bağlantı durumu](02-identify-ai-operations-that-require-a-connection.md) | Fiziksel ağ kesintisi, gerçek oturum ve aynı projedeki MVP senaryosu |
| HD görsel | [20.01 HD hazırlama ve teslim](../../20-hd-art/tickets/01-hd-artwork-preparation.md) | Bütünleşik senaryoda stil kapalı ve kaynak ölçüsünde hazırlama |
| Proje yazma sahipliği | [04.02 tek yazıcı](../../04-projects/tickets/02-enforce-single-writer-ownership.md) | |
| Bağımsız dışa aktarım | [18.02 Revision’a bağlı teslim](../../18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) | |
| Stil kapalı üretim | [09.02 stil seçme ve kapatma](../../09-style-profile/tickets/02-select-or-disable-a-style-profile.md) | |
| Codex durumları | [03.01 kurulum ve oturum tanısı](../../03-codex-connection/tickets/01-diagnose-installation-version-and-session-issues.md) · [03.02 giriş](../../03-codex-connection/tickets/02-sign-in-with-chatgpt.md) · [03.03 araç durumu](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) | Gerçek Finder/Dock tanısı ve tarayıcı girişi |
| Yerel tekrar ve hedef | [Piksel PNG hedefleri](../../../../../crates/core/tests/pixel_grid.rs) · [15.02 renk tarifi](../../15-palette-color-tools/tickets/02-create-a-local-color-variant.md) · [20.01 HD hedefleri](../../20-hd-art/tickets/01-hd-artwork-preparation.md) | Bütünleşik görsel onay |
| Araç ve iş sonucu | [05.01 iş durumları](../../05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) · [05.03 kapanış](../../05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) · [Paketli bozuk PNG ve belirsiz turn](../../../../../apps/desktop/tests/job-cancellation.e2e.test.ts) | Gerçek App-server olayları |
| Kullanım limiti | [05.04 sahte limit ve açık devam](../../05-generation-jobs/tickets/04-stop-submissions-at-the-usage-limit.md) | |

Gerçek kabul gözlemi ve gerçek gönderim örneklemi oluşmadı. Altı başarı ölçütü için değer kaydedilmedi. Sahte sağlayıcının sayaçları yerel iş günlüğü doğrulamasında kullanıldı.

[Phase Specification](../spec.md)
