# 05 · Jobs & Candidate Review

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [Viewer](06-image-editor.md#061--ortak-görsel-inceleme) · [Onay](07-approval.md). Queue ve Review birbirini tamamlar: iş yürütme durumu ile işten çıkan görselin değerlendirilmesi ayrı, fakat tek iş çalışma yüzeyinde birlikte sunulur.

**Yüzey sınırı:** 05.1 birden fazla Job arasında gezinme listesidir. 05.2 ve 05.3 aynı seçili Job'un tek detay/inceleme çalışma yüzeyinin farklı odaklarıdır (iş/slot bilgisi ve aday karşılaştırması); 05.4 bu yüzeyin durum varyantlarıdır. 05.2 için ayrı bir sonuç galerisi, 05.3 için ikinci bir job detay ekranı çizilmez. Paper, aynı yüzeyde iş özeti, aday kartları, seçili Candidate ve detay inspector'ının kompozisyonunu belirler; panel/sekme yerleşimi henüz kesin değildir. Spec 05 iş durumunu, spec 10 ve 12 hedef hazırlığı ve karşılaştırmayı aynı yüzeye ekler. Diğer yüzeyden erişimde aynı Candidate kimliği ve aynı viewer kullanılır; salt yerel import için sahte Job yaratılmaz.

**Paper çizim durumu (10 Aralık 2026):** [05 · Jobs & Candidate Review](https://app.paper.design/file/01M8Y5V35GSYN0E6VNV1BXF9Y8/p-1-0) üzerinde 17 checklist varyantı ve iki ek durum (yerel grid önizlemesi güncelleniyor, limit doğrulanarak kalktıktan sonra açık Continue) çizildi ve statik olarak görsel kontrol edildi. 1100px dar pencere bir Paper önerisidir; DS.0 kararı değildir. Çizim kutuları ürün kabulü, kullanıcı onayı, etkileşim testi veya gerçek Retina 1:1 doğrulaması anlamına gelmez. Klavye rotası, odak iadesi ve gerçek davranış interaktif doğrulamada kontrol edilecektir.

| Ekran | Ne çizilir |
| --- | --- |
| 05.1 · Job queue | Arka plan işleri, özet ve iptal |
| 05.2 · Job detail | Candidate Slot, Attempt, artifact/turn, retry/log |
| 05.3 · Candidate review | Dört adayın özgün ve hedef ölçülü karşılaştırması |
| 05.4 · Limit ve kurtarma | Kota, iptal, kapanış/uzlaştırma |

## 05.1 · Job queue

**Artboard’lar**

- [x] `05.1 · Jobs · Empty · 1440`
- [x] `05.1 · Jobs · Running and partial results · 1440`

### İçerik ve eylemler

Job ID, prompt özeti, art type/target, istenen slot sayısı, doğrulanmış aday sayısı, terminal başarı sayısı, bekleyen/hata/belirsiz slot özeti, durum ve zaman bilgisi. Open job/Review available candidates, Cancel job; iş listesi projeye ait. İş arka planda yürür; kabukta özet. Gerçek olay/adet bazlı ilerleme; belirsiz sürede spinner/phase metni, sahte yüzde/ara görüntü yok. Tüm slotlar başarıyla sonlanmadan tam başarı gösterilmez. Boş liste → Generate (AI durumuna göre). Job listesi onaylı Asset sayısını ilerleme olarak kullanmaz.

### Durumlar

- Boş, sırada, çalışıyor, kısmi sonuç, iptal, terminal ve limit; 05.2/05.4 durumlarından özet.

**İlgili ticket’lar:** [05.01](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md)

## 05.2 · Job detail

**Artboard’lar**

- [x] `05.2 · Job detail · Four slots three ready one failed · 1440`
- [x] `05.2 · Job detail · Retry slot 4 · 1440`
- [x] `05.2 · Job detail · Verified PNG awaiting turn · 1440`
- [x] `05.2 · Job detail · Candidate exists turn incomplete · 1440`
- [x] `05.2 · Job detail · Terminal success missing or invalid PNG · 1440`
- [x] `05.2 · Job detail · Unknown request outcome · 1440`

### İçerik ve eylemler

J-104 girdileri salt okunur. Dört sıralı slot (S1–S4), son attempt ve önceki denemeler, araç/adım, gerçek artifact, terminal sonuç, hata nedeni. Her hazır adayın thumbnail ve Review affordance’ı 05.3 ile aynı Candidate Slot kartının özet instance’ıdır; seçilince aynı çalışma yüzeyinde karşılaştırma odağı açılır. Başarısız slot thumbnail yerine hata gösterir. Slot retry ve Job cancel ayrı eylemler. Log detayında iş/slot/attempt ve hata korelasyon kimliği, olay zamanı; oturum anahtarı, varsayılan ham prompt/görsel içeriği yok. Generation Record geçmişi [08.3](08-library-and-asset-detail.md#083--generation-record--lineage) ile bağlı.

### Kanonik slot durumları

Dokuz domain durumu vardır. Başarısızlık iki ayrı görünüm varyantı taşır. Terminal başarı + geçersiz/eksik PNG hiçbir zaman başarılı slot değildir.

| Slot durumu (05 spec) / UI varyantı | Görsel / iş sonucu | Eylem |
| --- | --- | --- |
| Bekliyor | PNG yok, sırada | Yalnız Job cancel (05.1/10.3) |
| Çalışıyor | PNG henüz doğrulanmadı, turn sürüyor | Yalnız Job cancel (05.1/10.3) |
| Doğrulanmış aday / turn bekleniyor | PNG hazır; tam başarı değil | Review/Approve; retry yok |
| Başarılı | Doğrulanmış PNG + başarılı terminal | Review/Approve; retry yok |
| Aday mevcut / turn tamamlanamadı | PNG kalıcı; terminal hata/timeout/interrupted veya uzlaştırma | Review/Approve; eski aday korunur, uzlaştırma bitince açık kullanıcı denemesi mümkün |
| Başarısız · Turn completed / PNG unavailable | Başarılı terminal, fakat PNG eksik/bozuk; doğrulanmış Candidate yok | Artifact hatası açık; onay yok, kesin başarısız slot için uygun ise Retry |
| Başarısız · Attempt failed | PNG yok, kesin Attempt hatası; terminal başarı yok | Gerçek hata nedeni; uygun ise yalnız bu slotu Retry |
| Sonucu belirsiz | PNG yok, sağlayıcıya teslim/sonuç bilinmiyor | Uzlaştırma; otomatik retry yok; sonra açık kullanıcı denemesi |
| İptal edildi | PNG yok, iptal | Durum ve neden; yeni üretim açık kullanıcı eylemi |
| Yerel hazırlık tamamlanamadı (`preparationFailed`) | Source kayıtlı, Palette Lock bitmedi; AI sonucu ayrı tutulur | Open in Editor ile paleti uygula; Retry yok, yeni AI isteği gerekmez |

Attempt terminal bilgisi ve artifact doğrulaması iki ayrı alan. Candidate'nin approval pending/approved sonucu üçüncü alan; onay job sonucunu değiştirmez. Revision aktifliği burada iş başarısı olarak kullanılmaz. Aynı artifact/olay ikinci aday oluşturmaz. S4 yeni Attempt alırken S1–S3 ve J-104 kimlikleri korunur; başarılı slotlar tekrar edilmez, tamamen yeni üretim ayrı Job. MVP 1’de otomatik retry yoktur, her retry’ı kullanıcı başlatır. Retry'nin yeni AI isteği olduğu anlaşılır.

### Durumlar

- Kanonik tablodaki dokuz durum ve başarısızlığın iki görünüm varyantı; retry pending/uzlaştırma ve log detayları.

**İlgili ticket’lar:** [03.03](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/03-verify-image-tool-availability.md) · [05.01](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) · [05.02](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/02-retry-a-failed-candidate-slot.md) · [05.03](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) · [06.02](../../../specs/mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) · [19.01](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) · [21.03](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

## 05.3 · Candidate review

**Artboard’lar**

- [x] `05.3 · Review · Four candidates source and target 32x32 · 1440`
- [x] `05.3 · Review · Missing slot and pending turn · 1440`
- [x] `05.3 · Review · Grid uncertain manual adjustment · 1440`
- [x] `05.3 · Review · HD aspect and target · 1440`
- [x] `05.3 · Review · Narrow comparison · 1100`
- [x] `05.3 · Review · Grid preview updating · 1440`

### İçerik ve eylemler

05.2 ile aynı seçili Job/Slot/Attempt bağlamı korunur; job özeti, retry/cancel ve hata durumu aynı 05.2 bileşenlerinden gelir. CSS Grid karşılaştırma önerisi: her kart aynı Candidate kimliği altında büyük Original Source (gerçek ölçü), Prepared (Target Size, gerçek hazırlanmış ölçü), 1:1 ve nearest büyütülmüş hedef sonucu. Küçük 32×32 görüntüyü kart dolduracak şekilde büyütüp 1:1 yazma. İş sırası/attempt uyarısı, seçili kart, teknik grid/palet/alfa kontrolü; estetik skor yok. Slot henüz Candidate üretmediyse placeholder 05.2 durumuyla gösterilir; seçim/approval yalnız doğrulanmış adayda. C-102'de kayıp kılıç ucu, C-103'te bulanık grid uyarısı; kullanıcı okunabilirliğe göre seçim yapar.

C-103 seç → spec 10 ve 12’nin ortak grid aracı olan [06.2](06-image-editor.md#062--pixel-grid-ve-boyut) ile aynı X/Y pitch, phase ve pad/crop kontrolleri; yalnız bu adayın korunmuş Source'undan yerel önizleme yeniden hesaplanır. Diğer kartlar ve job değişmez. Preview pending iken eski görüntü yeni değer gibi sunulmaz; güncel önizleme onaya bağlanır. Grid belirsizliği teknik uyarıdır; elle ayar ve gerçek görüntü incelemesi, otomatik başarı/onay yok. Belirsizlik [12.03’te kararlaştırılan güven ölçütüyle](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md) işaretlenir; sahte confidence puanı yok.

Seç → Approve ([07](07-approval.md)) veya Open in Editor ([06](06-image-editor.md)); gösterilen tam hazırlanmış sonuç ve ayarlar taşınır, ham Source'a sessiz dönüş yok. İlk onaydan sonra aynı sonuç yeni yerel düzeltmenin başlangıcı. Slotta başka Attempt'ten korunmuş bir Candidate varsa seçilen Candidate ID açık. HD kartında Source/Target/Actual, aspect/pad/crop ve yerel resample; grid uyarısı/nearest blok zorlaması yok.

Yerel review çevrimdışı devam eder; yeni AI işi açmaz. Dar ekranda kart alanı scroll/odaklanabilir; karşılaştırma ölçeği/1:1 ve kimlik korunur. Klavyeyle kartlar ve seçme/onay erişilebilir.

### Durumlar

- Hazır, eksik slot, turn bekleyen doğrulanmış aday, grid belirsiz, preview pending, HD; onay uygunluğu 07.4.

**İlgili ticket’lar:** [06.02](../../../specs/mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) · [10.01](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) · [12.01](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) · [12.02](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/02-adjust-an-uncertain-grid-manually.md) · [12.03](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md) · [13.01](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) · [19.01](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md) · [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md)

### Kenara ayırma (25 Aralık 2026)

İnceleme inspector'ında **Set aside** adayı incelemeden çıkarır, **Bring back** geri alır. Slots başlığındaki **Set aside the other N** (seçim yapıldıysa) veya **Set aside all N** kalanları tek adımda ayırır; bildirimdeki **Undo** geri döndürür. Kenara ayrılan kart soluk görünür, `Set aside` yazar ve yine onaylanabilir. Dosya silinmez.

**Reuse request**, iş ayrıntısında ve incelemede başlığın sağında durur; iş sürerken görünmez. Kullanıcı başka bir uygulamadayken biten ya da duraklayan işi sistem bildirimi haber verir, tıklama işi açar.

Uzun Asset adı karşılaştırma kartına taşmaz; kartta yalnız `Approved` yazar, ad slot kartında iki satıra kadar görünür.

## 05.4 · Limit ve kurtarma

**Artboard’lar**

- [x] `05.4 · Jobs · Usage limit known reset · 1440`
- [x] `05.4 · Jobs · Usage limit unknown reset · 1440`
- [x] `05.4 · Jobs · Cancelling partial completion · 1440`
- [x] `05.4 · Jobs · Recovery after shutdown · 1440`
- [x] `05.4 · Jobs · Limit cleared explicit continue · 1440`

### İçerik ve eylemler

Limit: yeni gönderimler durur. Kota durumu ChatGPT hesabına aittir, başka hesaba geçince önceki hesabın durumu saklanır; hazır adaylar inceleme/onaya açık kalır. Gerçek reset zamanı varsa göster; yoksa uydurma yok. Recheck, doğrulanmış blok kalkışı, sonra kullanıcı açıkça devam eder. Hiç gönderilmemiş slotlar proje yeniden açıldığında Waiting kalır ve kota açıkken de tek bir Continue ile sürer. Bağlantısızlık/kota dolması/sonucu bilinmeyen istek ayrı mesaj.

Cancel pending → sonuç: doğrulanmış adaylar korunur; henüz sonuç yoksa iptal/belirsiz durum gerçek günlüğe göre. Close ve restart sonrası uzlaştırma; doğrulanmış artifact varsa terminal bilinmiyorsa "Candidate available / turn incomplete"; kayıtlı terminal başarı korunur. Hash doğrulanmamış geçici dosya aday değil. Belirsiz gönderim tekrar edilmez, diğer cihazın pending işleri başlamaz. Worker recovery [10.4](10-shared-dialogs-and-states.md#104--worker-ve-veri-kurtarma). PNG hazırken bekleme/interrupt protokolünün ilk 5+5+5 sn üst sınırı core kararı; normal üretim için 15 sn countdown tasarlama. Hata/iptal/kota ayrı gerekçe ve log. Tamamlanmış adaylar hiçbirinde otomatik silinmez.

### Durumlar

- Reset biliniyor/bilinmiyor, cancel pending, yeniden açılışta doğrulanmış PNG ve belirsiz gönderim.
- İş günlüğü bozuk, daha yeni sürümlü veya erişilemez: Generate ve Jobs üstünde üretimin neden kapalı olduğunu gösteren bildirim. Bozuk günlükte **Set journal aside…** ve belirsiz istek uyarılı onay. Okunamayan tek iş için sayı ve iş kimlikleri. [Kural](../../../tech-stack.md#bozuk-is-gunlugu)

**İlgili ticket’lar:** [04.03](../../../specs/mvp-01-single-image-production/04-projects/tickets/03-close-and-reopen-a-project.md) · [05.02](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/02-retry-a-failed-candidate-slot.md) · [05.03](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) · [05.04](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/04-stop-submissions-at-the-usage-limit.md)

**Spec:** [05](../../../specs/mvp-01-single-image-production/05-generation-jobs/spec.md) · [06](../../../specs/mvp-01-single-image-production/06-generation/spec.md) · [10](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/spec.md) · [11](../../../specs/mvp-01-single-image-production/11-real-size-view/spec.md) · [12](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/spec.md) · [13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · [20](../../../specs/mvp-01-single-image-production/20-hd-art/spec.md).
