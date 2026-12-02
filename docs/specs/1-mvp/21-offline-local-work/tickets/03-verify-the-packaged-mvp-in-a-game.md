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

**Status:** ready-for-agent

- [ ] E2E (1. Açılış): Sahte sağlayıcıyla Codex kurulu, protokol uyumlu ve oturum yok durumları sırayla gösterilir; girişten sonra oturum açık ve görsel aracı kullanılabilir görünür.
- [ ] E2E (2. Proje): “Ormancı Platformer” projesi seçilen `art` klasöründe oluşturulur.
- [ ] E2E (3. Stil): “Alevli” profili 16 renklik kilitli paletle oluşturulur; bir üretim profille, bir üretim stil kapalıyken yapılır ve kapalı üretime profil kuralı veya palet uygulanmaz.
- [ ] E2E (4. İlk karakter): 32×32 ve 4 adaylı işte bir aday hata verir, üçü korunur ve yalnız eksik aday yeniden üretilir; “grid belirsiz” adayın piksel ölçüsü elle ayarlanır ve karşılaştırma boyunca yeni AI işi açılmaz.
- [ ] E2E (5. Seçme ve düzeltme): Onayla Asset ve ilk Revision oluşur; “kılıcı mavi yap” düzenlemesi, arka plan kaldırma, grid, 1:1 ölçü, eşiğin geri çekilince kılıç ucunu yeni iş açmadan geri getirmesi, palet eşitleme, silgi ve 64×64 büyütme sonrası onay aynı Asset’e yeni Revision ekler; ilk revizyon ve Source korunur.
- [ ] E2E (6. Referansla üretim): Referansla yeni poz ayrı Asset olarak onaylanır; kırmızı iksirin üç tonu maviye eşlenir, tıpa pikselleri önizlemede görünür ve mavi iksir yeni AI işi açılmadan ayrı Asset ve ayrı PNG olur.
- [ ] E2E (7. Kütüphane): Proje kapatılıp açıldıktan sonra şövalye aranır, etiketle filtrelenir; prompt, ayar ve kaynak görünür, görsel ve üretim kaydı proje klasöründedir.
- [ ] E2E (8. HD): Stil kapalı HD üretimde grid, tam sayı blok ve palet kilidi kendiliğinden uygulanmaz; kaynak ölçüsünde dışa aktarılan PNG’nin ölçüsü ve saydamlığı doğrulanır.
- [ ] E2E (9. Dışa aktarım): Şövalye 64×64 şeffaf PNG olarak doğrulanıp dışa aktarılır ve kılıç ucu görünür; sonraki revizyon teslim dosyasını değiştirmez, yeniden dışa aktarma seçilince güncellenir.
- [ ] E2E (10. İçe aktarma ve çevrimdışı): Bağlantı yokken 21.01 akışı aynı projede tamamlanır ve AI işlemleri bağlantı gerektiğini bildirir.
- [ ] Manuel kanıt: Gerçek Codex oturumuyla 4 adaylı üretim, prompt düzenlemesi ve referanslı üretim yürütülür; 64×64 şeffaf şövalye PNG’si bir Godot 4 projesinde saydam zeminle açılır ve kanıt kaydedilir.
- [ ] Manuel kanıt: Developer ID imzalı ve notarize DMG temiz bir macOS hesabında kurulup açılır, gerçek native eklentiyi yükler ve örnek PNG yazar. Windows bir yayımlama taahhüdü değildir.
- [ ] PRD 1 “Ek kabul ölçütleri” tablosunun her satırı onu sınayan ticket’ın kanıtına bağlanır; kanıtı olmayan satır açık sorun olarak yazılır.
- [ ] Başarı ölçütleri: PRD 1’deki altı ölçüt yerel iş kayıtları ve gözlemle ölçülüp kaydedilir; bu değerler geçme şartı değildir, hedef değerler ilk denemelerden sonra belirlenir. Aynı işte başarısız aday sırasının yeni Generation Attempt’i yeni ilk iş sayılmaz fakat istek sayısına dahildir; saf yerel içe aktarım AI asset’i sayısına dahil edilmez; sağlayıcı bekleme süresi etkin yerel düzeltme süresine girmez; boş ölçüm kümesinde oran raporlanmaz.
- [ ] MVP 2’ye geçiş kararı geçildi/geçilemedi sonucu, E2E ve manuel kanıtların bağlantıları ve açık sorunlarla kaydedilir.
- [ ] Klasör açma, aday seçme ve işi iptal etme yalnız klavyeyle tamamlanır. UI değişikliklerinde ci.yml / accessibility odak ve klavye davranışını denetler.
- [ ] Gerçek izinli App-server oturumunda kurulum/protokol ve hesap türü tanısı, dört ayrı Candidate Slot, tek referans ve prompt edit gerçek item/turn olayları üzerinden gözlenir. Görsel araç final PNG dosya SHA/ölçüsü doğrulanır; native kalite/size/mask/partial/seed kullanılabilir gösterilmez ve gönderilmez. Gerçek kullanım kotası yapay hata üretmek için tüketilmez.
- [ ] Paketlenmiş uygulamada sahte sağlayıcıyla PNG hazır ancak terminal olay gelmeyen senaryo, bozuk PNG ve yinelenmiş bildirim sınanır. Korunan artifact hash’i yeniden açınca aynı; başarısız/sonucu belirsiz deneme otomatik gönderilmez, yanlış tam başarı görünmez.
- [ ] Yerel 16×16, 32×32, 64×64 ve 128×128 PNG hedefleri ile HD 2048×2048/3840×2160 ölçüleri kaynak ölçüsünden bağımsız doğrulanır. Hedef pixel art oranı/grid/palet ve alfa elle onaylanır; HD’de grid/palet uygulanmaz.
- [ ] Kayıtlı iksir kaynağı, aynı seçim/maske, açık renk eşlemesi ve algoritma sürümü ile bağlantısız iki seed’siz işlem eşit RGBA verir; seçim dışı ve alfa korunur, AI çağrısı yoktur. Ayrı isteğe bağlı malzeme varyasyonu örneğinde aynı seed tekrarı eşit RGBA verir; farklı seed kaynağı değiştirmez.
- [ ] Godot PNG açma testinde o gün projeye uygun kararlı Godot 4 sürümü seçilip tam sürüm ve import sonucu kaydedilir; bütün Godot 4 sürümleri destekleniyor iddiası yoktur.

[Phase Specification](../spec.md)
