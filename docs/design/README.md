# GameArtCraft · Paper tasarım haritası

Bu harita GameArtCraft’ın masaüstü çalışma akışlarını, ortak Paper bileşenlerini, artboard checklist’lerini ve bunların bağlı olduğu ticket’ları gösterir. Aşağıdaki ortak çalışma düzeni ve 00–10 numaralı sayfalar, MVP 1’de ilk şeffaf PNG’ye giden kullanıcı yolunu tanımlar. Sonraki MVP’ler aynı düzeni kendi haritalarında sürdürür.

Paper’da kurgusal proje verileri kullanılır. Açık tasarım seçimleri ilgili artboard üzerinde değerlendirilir. Yerel MVP geliştirmesi için kayıtlı GO geçerlidir. Dağıtım kapalıdır. Her aşamanın ürün başlangıcı ve kabul kanıtları PRD ile ticket’larda izlenir. [Kullanım izni](../references/ai-access-validation.md#kullanım-izni) · [MVP 2 geçiş kararı](../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md#mvp-2-geçiş-kararı--19-aralık-2026)

| MVP | Tasarım haritası | Paper sayfaları | Klasör |
| --- | --- | --- | --- |
| 2 | [Godot Game Assets](pages/mvp-02-godot-game-assets/README.md) | 11–17 | [Paper](https://app.paper.design/files/01MABXD1PRGAFG6TFW0SBPZM5F) |
| 3 | [Art Production & Editing](pages/mvp-03-art-production-and-editing/README.md) | 18–26 | [Paper](https://app.paper.design/files/01MABXVS8997EE8DPSBFXNC872) |
| 4 | [Project Memory & Library](pages/mvp-04-project-memory-and-library/README.md) | 27–32 | [Paper](https://app.paper.design/files/01MABXVTK7EXNF2EMK39FY4SZQ) |
| 5 | [Automation & Delivery](pages/mvp-05-automation-and-delivery/README.md) | 33–39 | [Paper](https://app.paper.design/files/01MABXVVXH617JKQSM91N9V6BY) |

## Kaynak ve karar sınırı

- Bağlayıcı davranış: [PRD 1](../prd/mvp-01-single-image-production.md), [MVP spec/ticket'ları](../specs/mvp-01-single-image-production), [ürün kararları](../prd/decisions.md), [GLOSSARY](../../GLOSSARY.md) ve [teknoloji yığını](../tech-stack.md).
- [Açık kararlar](../prd/open-decisions.md): gerçek sağlayıcı örnekleriyle arka plan ayırma ve eşik kabulü (14.03), Retina 1:1 doğrulaması, Codex sözleşmesi (03.01) ve kullanıcı deneyimi kararları. Paper bu deneylerin sonucunu icat etmez. Grid güven ölçütü artık açık karar değildir: [12.03 kararı](../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md) uygulamada kullanılıyor. Gerçek sağlayıcıyla bütünleşik grid kabulü açıktır.
- Bu dokümanlarda **öneri** çizim başlangıcıdır; navigasyon, yerleşim, kontrol tipi, renk, tipografi, metin ve henüz açık kullanıcı etkileşimleri Paper'da birlikte tasarlanır. Mevcut kesinleşmiş ürün kısıtları bağlayıcıdır; yeni veya değişen davranış önce Paper'da değerlendirilir, kullanıcıyla anlaşılır ve sonrasında ilgili PRD/spec/ticket'lara işlenir. Çizime başlamak için önceden bir karar turu gerekmez.
- UI dili henüz ürün kararı değil. Artboard adları ve örnek kontrol etiketleri İngilizce; açıklamalar Türkçe. Domain anlamları GLOSSARY'ye uyar; UI dili Paper'da kararlaştırılır.

## Paper’da tasarım sırasında görüşülecek konular

Bunlar **ön hazırlıkta kapatılacak karar listesi değil**, ilgili ekranı çizerken sorulacak tasarım sorularıdır. Alternatif etkileşimler aynı artboard üzerinde veya gerektiğinde farklı varyantlarda denenebilir. Kullanıcının Paper'da seçtiği davranış not edilir, ardından ilgili ürün/spec/ticket'lar uyumlu hâle getirilir. Teknik deney gerektiren konularda Paper kullanıcıya görünen davranışın tasarımını yapar; algoritma, gerçek sağlayıcı erişimi ve kabul sonuçları deneyle doğrulanır.

| Paper konusu | Çizimde incelenecek davranış ve mevcut sınır | İlgili yüzey |
| --- | --- | --- |
| Yerel düzenlemede Candidate kimliği ve kalıcılık | 14.01 ve 15.01 yeni aday sonucu ister; 14.02 aynı adayın eşik öncesi kaynağıyla yeniden değerlendirme, 16.01 açık düzenleme üzerinde Undo ister. Paper’da kullanıcı düzenleme, Apply/otomatik kayıt, Undo ve kapanış akışını görerek karar verir: her ara adım için ayrı kalıcı Candidate mı, açık düzenleme oturumu mu, kayıt ne zaman yapılır? Mevcut kalıcı Candidate ile hesaplanan önizleme ayrıdır; onay yalnız kesinleşen geçerli aday sonucuna bağlanır. | [06.1](pages/mvp-01-single-image-production/06-image-editor.md#061--ortak-görsel-inceleme), [07.4](pages/mvp-01-single-image-production/07-approval.md#074--approval-states), [10.3](pages/mvp-01-single-image-production/10-shared-dialogs-and-states.md#103--confirmation-ve-kapanış) |
| Aday sayısı sınırı | 4 aday kabul örneğidir. Uygulama 1–4 aday kabul eder, ancak bu aralık ürün kararı olarak kaydedilmedi. Paper’da sayı kontrolü, varsayılan ve izinli aralık kullanım akışıyla değerlendirilir; seçim ürüne işlenir. Sağlayıcı kotası ve core uygunluğu ayrı teknik kısıtlardır. | [04.1](pages/mvp-01-single-image-production/04-generation-composer.md#041--generate-composer) |
| Profil referansı + açık referans | MVP tek referans yolunu kullanır. İkisi birlikte seçildiğinde görünür referans seçimi/önceliği Paper’da tasarlanır; iki görseli sessizce gönderme. Kullanıcı gönderilecek kesin referansı görür. | [03.2](pages/mvp-01-single-image-production/03-art-direction.md#032--style-profile), [04.1](pages/mvp-01-single-image-production/04-generation-composer.md#041--generate-composer) |

Grid belirsizliğinin kullanıcıya sunumu (05.3/06.2) ve arka plan temizleme/eşik etkileşimi (06.4) de Paper’da çizilir. Grid belirsizliği 12.03’ün karara bağlanan güven ölçütüne göre işaretlenir. 14.03’ün gerçek sağlayıcı kanıtı açıktır ve sonucu önceden varsayılmaz.

## Ortak çalışma yüzeyleri

Tasarım birimi spec değil, kullanıcının yaptığı iştir. Yeni bir spec mevcut çalışma yüzeyine kontrol, içerik veya durum ekliyorsa mevcut yüzey geliştirilir; yeni navigasyon hedefi oluşturulmaz. **39 ekran grubu, 39 bağımsız uygulama ekranı anlamına gelmez.** Paper sayfaları çizim organizasyonudur; artboard'lar aynı ekranın panel, araç, durum ve iş akışı varyantlarını da içerir.

| Çalışma yüzeyi | Birleştirilen davranışlar | Çizim sahibi |
| --- | --- | --- |
| Generation Composer | Metinden üretim, referanslı üretim, isteğe bağlı stil/palet, HD/pixel art, AI prompt edit; aynı form, farklı bağlam | [04](pages/mvp-01-single-image-production/04-generation-composer.md) |
| Job Detail & Candidate Review | Job/Slot/Attempt ilerlemesi, kısmi sonuç, grid ve hedef ölçüde aday karşılaştırması; tek iş yüzeyi. İş detayları ve görsel inceleme aynı seçili job/slot/candidate bağlamında | [05.2–05.4](pages/mvp-01-single-image-production/05-jobs-and-candidate-review.md#052--job-detail) |
| Image Editor | Grid, ölçü, alfa, palet, renk eşleme, silgi ve HD. Tek editör, aktif araca göre değişen inspector; Review'daki grid kontrolü bunun compact instance'ı | [06](pages/mvp-01-single-image-production/06-image-editor.md) |
| Image inspection | Source, prepared Candidate, Revision ve teslim PNG'si aynı viewer'ın farklı rolleri. Review, Editor, Asset Detail ve Export kendi kimlik bağlamıyla kullanır | [06.1](pages/mvp-01-single-image-production/06-image-editor.md#061--ortak-görsel-inceleme) |
| Approval | Yeni Asset, düzeltme Revision'ı, bağımsız Variant; aynı onay yüzeyinin amaç ve durum varyantları | [07](pages/mvp-01-single-image-production/07-approval.md) |
| Library & Asset Detail | Onaylı Asset ve Candidate erişimi, arama, etiket, kayıt, lineage; önceki Revision ve export bağlantısı aynı detay yüzeyinde | [08](pages/mvp-01-single-image-production/08-library-and-asset-detail.md) |
| PNG Export | Pixel art/HD, doğrulama, receipt ve yeniden teslim aynı onaylı Revision bağlamında | [09](pages/mvp-01-single-image-production/09-png-export.md) |

Örnek: spec 05'teki çalışan job ekranı, spec 10'daki grid düzeltmesi ve spec 12'deki hedef ölçüde aday incelemesi üç ayrı ekran olarak tasarlanmaz. Kullanıcı 05.3'te aynı job'un adaylarını karşılaştırırken 06.2 grid kontrolünün compact instance'ını kullanır. Bir adayın kapsamlı düzenlemesine geçerse 06 aynı sonuç/ayarlarla açılır. Yerel grid ayarı Job veya Attempt kimliğini değiştirmez. Job queue (05.1) yalnız birden çok iş arasında gezinmek içindir; aday karşılaştırmasının yeniden tasarlandığı ikinci galeri değildir.

## Paper sayfaları ve çizim sırası

Ortak Design System, `pages/design-system.md` altında; MVP 1 ekran dokümanları `pages/mvp-01-single-image-production/` altında tutulur. Her satır bir Paper sayfası (DS üç ayrı sayfa); spec numarası ekran numarası değildir. Aynı yüzeyi etkileyen ticket'lar aynı tanımı genişletir.

| Sıra | Sayfa | Ekran grupları | Grup | Artboard | Paper |
| --- | --- | --- | ---: | ---: | --- |
| 1 | [Design System](pages/design-system.md) | DS · Logo / Foundations / Components (desenler Components içinde) | 3 DS sayfası | TBD | [Paper](https://app.paper.design/file/01M8V0XST8H6PV3H7BSVM1S3FB) |
| 2 | [00 · Shared Shell](pages/mvp-01-single-image-production/00-shared-shell.md) | Pencere kabuğu, proje içi navigasyon, çalışma bağlamı | 3 | 10 | [Paper](https://app.paper.design/file/01M8Y5SRB5T1TG1A89SG5W56AH/p-1-0) |
| 2 | [10 · Shared Dialogs & States](pages/mvp-01-single-image-production/10-shared-dialogs-and-states.md) | Kalıcılık, hata, erişim, onay ve kurtarma desenleri | 5 | 14 | [Paper](https://app.paper.design/file/01M8Y5VNSGEVCPV3PMEBJQYY9E/p-1-0) |
| 3 | [01 · Projects & Import](pages/mvp-01-single-image-production/01-projects-and-import.md) | Proje seçimi/oluşturma/açma, PNG içe aktarma | 3 | 9 | [Paper](https://app.paper.design/file/01M8Y5TNAE7WH3Y1GT4A232885/p-1-0) |
| 3 | [02 · AI Connection](pages/mvp-01-single-image-production/02-ai-connection.md) | Yerel Codex tanısı, oturum, araç kabiliyeti | 3 | 10 | [Paper](https://app.paper.design/file/01M8Y5TRVMCHXS585A2RP9V05N/p-1-0) |
| 4 | [03 · Art Direction](pages/mvp-01-single-image-production/03-art-direction.md) | Palette, Style Profile | 2 | 6 | [Paper](https://app.paper.design/file/01M8Y5TW85Q6EN74NFVMFDD353/p-1-0) |
| 5 | [04 · Generation Composer](pages/mvp-01-single-image-production/04-generation-composer.md) | Metin, referans, AI prompt edit — tek form ailesi | 3 | 10 | [Paper](https://app.paper.design/file/01M8Y5TZVQKM8YWNMKX2R8HFG5/p-1-0) |
| 5 | [05 · Jobs & Candidate Review](pages/mvp-01-single-image-production/05-jobs-and-candidate-review.md) | Kuyruk, slot/attempt detayları, hedef ölçüde karşılaştırma | 4 | 19 | [Paper](https://app.paper.design/file/01M8Y5V35GSYN0E6VNV1BXF9Y8/p-1-0) |
| 6 | [06 · Image Editor](pages/mvp-01-single-image-production/06-image-editor.md) | Yerel grid, alfa, renk, silgi, boyut, ortak görsel inceleme | 6 | 24 | [Paper](https://app.paper.design/file/01M8Y5V6ZZVMYE6ACWXEMP2DC3/p-1-0) |
| 6 | [07 · Approval](pages/mvp-01-single-image-production/07-approval.md) | Yeni Asset, düzeltme Revision'ı, bağımsız Variant, onay durumları | 4 | 13 | [Paper](https://app.paper.design/file/01M8Y5VACTD7AVHCTCXFZ9BQJK/p-1-0) |
| 7 | [08 · Library & Asset Detail](pages/mvp-01-single-image-production/08-library-and-asset-detail.md) | Galeri, arama, kayıt ve soy ilişkisi | 3 | 25 | [Paper](https://app.paper.design/file/01M8Y5VE3YSGDE3N74K13SJ61S/p-1-0) |
| 8 | [09 · PNG Export](pages/mvp-01-single-image-production/09-png-export.md) | Revizyona bağlı PNG teslimi, doğrulama, yeniden açma | 3 | 11 | [Paper](https://app.paper.design/file/01M8Y5VHNK06DWCS39CFMQ3N56/p-1-0) |

Toplam **39 ekran grubu, 151 artboard** (DS, Base shell ve satır başlıkları hariç; 1 koşullu yerel kayıt artboard’u dahil). Bu sayı Paper kararlarıyla değişebilir; ürün kapsamı değişmez.

Önce DS ve 00/10; sonra uçtan uca pixel art akışı (01 → 04 → 05 → 07 → 06 → 07 → 08 → 09). 02 ve 03 akışa bağlanır. HD ve offline varyantları aynı yüzeylerden geçirilir; son turda hata/kurtarma ve dar pencere artboard'ları tamamlanır. Her ekran grubunun checklist'i çizim kapsamını, İlgili ticket’lar bölümü ise ürün davranışının kaynaklarını gösterir.

## Akış haritası

- Başlangıç → Project seç/oluştur/aç → Library (önerilen proje giriş yüzeyi). AI Connection bağımsız açılabilir; giriş, yerel projeye erişim için kapı değildir.
- Library → Generation Composer → Jobs → Candidate Review → doğrudan Approval veya Image Editor → Approval → Asset Detail → PNG Export → teslim PNG inceleme.
- Library / Asset Detail → referansla üret (bağımsız Asset amacı) veya AI prompt edit (aynı Asset düzeltmesi) → aynı Jobs/Review → Approval.
- Asset Detail → yerel düzeltme veya bağımsız renk varyantı → aynı Image Editor → Approval. Açık Candidate üzerinde yerel araçlarla devam edilir; mevcut Revision doğrudan değiştirilmez.
- Import PNG → korunmuş Source + Candidate → Image Editor → Approval → Export. Bu yol, Library ve kayıtlı sonuçlara erişim dahil, AI olmadan çalışır.
- Uzun işler sürerken başka proje içi yüzeye geçilebilir; Jobs görünürlüğü korunur. Kapanış/yeniden açılışta proje ve iş kayıtları uzlaştırılır.

## Paper çalışma düzeni

1. İlgili ekran grubunun içeriğini ve ticket'larını oku.
2. Paper'da ortak tasarım sistemini kullanarak ekranı ve anlamlı durumlarını çiz; karar verilmemiş görsel veya etkileşim seçimini çizim üzerinde tartış.
3. Kullanıcının seçtiği yaklaşımı Paper'da uygula ve not et.
4. İlgili tasarım dokümanını, davranış değiştiyse PRD/spec/ticket'ı güncelle; ancak seçilen tasarımın karşılandığı artboard'u tamamlandı olarak işaretle.

İlk adım için hazır ürün kararı listesi veya ayrı bir ön tasarım çalışması gerekmiyor.

- Her sayfada numaralı `NN.M` başlığı ana ekranı veya ekran grubunu, altındaki **Artboard’lar** checklist’i ise Paper’da çizilecek somut varyantları gösterir. İçerik ve eylemler, Durumlar ve ticket bağlantıları ekran grubunun ortak tanımıdır.
- Artboard adı: `NN.M · Surface · Variant · Width`. DS için `DS.n`. 1440 mantıksal pencere genişliği önerilen çizim tabanı; dar masaüstü genişliği DS.0'da seçilir. Native macOS menü, titlebar ve sistem diyaloglarına alan bırakılır. Mobil/web tasarımı yok.
- DS token'ları tek kaynak; ortak kabuk 00, ortak durum çerçevesi 10, görsel sunumu 06.1, onay 07 ve job durumları 05 tek kanonik tanım. Proje yazma engelinin içeriği 01.2, worker reconnect 10.4, limit 05.4, export overwrite 09.3'tedir. Kabuk/bağlantı/feature artboard'ları bu durumları instance olarak gösterir; davranış yeniden çizilmez. Ortak durum sahibinin artboard'u ile farklı bağlamdaki instance kompozisyonu aynı tasarım görevi değildir.
- Koşullu artboard'lar Paper'da ilgili davranışı tartışmak ve alternatifleri denemek için kullanılabilir; örneğin kaydedilmemiş yerel düzenleme uyarısı seçilecek kayıt modeline bağlıdır. Seçilen davranış gerektirmiyorsa bu artboard çizim planından çıkarılabilir. Onay öncesi mevcut Candidate, hesaplanan önizleme ve yeni aday sonucu ayrımı 06.1'de kanoniktir.
- Yalnız anlamlı kompozisyon, işlem veya durum değişiminde ayrı artboard. Küçük varyantlar aynı artboard'da component state olarak gösterilebilir. Numaralar kalıcı; kaldırılan numara yeniden kullanılmaz.
- Paper sayfası oluşturulunca bu dosyaya sayfa bağlantısı eklenir. Çizim, etkileşim alternatiflerini değerlendirme ve karar verme aynı Paper oturumunda yürür. Kullanıcıyla seçilen değerler DS.0 ve ilgili ekranın Paper kararlarına yazılır; ürün davranışı etkileniyorsa ilgili PRD/spec/ticket da bu seçimle güncellenir. Çizim tamamlandıkça checklist işaretlenir. Her artboard'da örnek veri, etkileşim notu, bağlı ekran ve durum kaynağı belirtilir.
- Çizim tamamlanmış sayılmak için checklist, erişilebilir klavye rotası, kaynak/sonuç kimliği, işlem uygunluğu, dar pencere ve ilgili ticket kabul ölçütleri birlikte kontrol edilir. Uygulama yalnız ilgili ticket'ın kapsamını uygulayacak; tam harita daha sonraki MVP’nin özelliğini erken ekleme gerekçesi değildir.

## Ortak örnek proje (kurgusal)

Tüm sayfalarda aynı kimlikler kullanılır; boyutlar gerçek sağlayıcı garantisi değil artboard fixture'ıdır.

| Nesne | Örnek |
| --- | --- |
| Project | **Ormancı Platformer**, `~/Games/Ormanci/art/`, yazılabilir yerel proje |
| Palette / Style Profile | **Ember 16** (16 renk), **Alevli** (pixel art, kurallar, referans, palet kilidi); stil kapalı ayrı üretim |
| Generation Job | J-104, “Kılıçlı şövalye”, hedef 32×32, 4 slot; S1/C-101 iyi, S2/C-102 kılıç ucu kayıp, S3/C-103 grid belirsiz, S4 kesin hata; yalnız S4 ikinci Attempt ile C-104 |
| Source / Candidate | C-101 kaynak SRC-101 (1024×1024 örnek), hedef önizleme 32×32; onaydan önce Asset/Revision kimliği yok |
| Asset / Revision | A-01 **Knight**, R1 (32×32, C-101 onay sonucu); AI prompt edit J-105 → SRC-105 → C-105, bundan türetilen yerel son aday C-106 → R2 (64×64, Asset düzeltme parent A-01/R1). C-106 son sonuç örneğidir; ara Apply/Undo adımlarının kalıcı kimlik sayısını belirlemez. R1 değişmez |
| Bağımsız örnekler | A-02 **Knight – alternate pose**, A-01/R1 referansından; A-03 **Red potion**, A-04 **Blue potion**, A-03/R1'den yerel renk varyantı; A-05 **Chest** |
| HD | C-201 → A-06/R1 **Forest guardian**, stil kapalı, örnek kaynak 1536×1024; kaynak ölçüsü hedef veya 2048×2048 contain / 3840×2160 açık crop örneği |
| Import | C-301, `~/Downloads/fern.png` → proje içi SRC-301; dış dosya taşınsa da yerel kaynak kalır; onay sonrası A-07/R1 |
| Export | E-01, A-01/R1 → `~/Games/Ormanci/game/art/knight.png` (32×32); R2 onayı E-01'i değiştirmez; aynı yola açık yeniden teslimle E-02 (64×64); E-01, R1'e bağlı önceki teslim kaydı olarak kalır ve o yol artık E-02 dosyasını içerir |

Örnek durumlar aynı anda olmak zorunda değildir; artboard varyantları zamanın farklı noktalarını gösterir. Hiçbir örnek canlı kullanıcı verisi, gerçek hesap, log veya erişim bilgisi içermez.

## Ayrı ürün ekranı gerektirmeyen ticket’lar

- [03.04 · Desktop walking skeleton](../specs/mvp-01-single-image-production/03-codex-connection/tickets/04-desktop-walking-skeleton.md): uygulama/çekirdek sürümü 00.1 ve worker recovery 10.4; IPC, paket smoke ve CI ayrı kalıcı ürün arayüzü değildir.
- [12.03 · Grid detection evaluation](../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md): örnek aday deney ve karar kaydı; 05.3/06.2 belirsizlik uyarısı ve elle ayarın kanonik tasarımıdır.
- [14.03 · Background removal method](../specs/mvp-01-single-image-production/14-background-transparency/tickets/03-decide-the-background-removal-method.md): yöntem ve eşik öncesi kaynak araştırması; deney sonucu 06.4’te mevcut aracın davranışını belirler.
- [21.03 · Packaged MVP acceptance](../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md): PRD 1’in uçtan uca senaryosu, paketlenmiş macOS uygulaması, gerçek izinli AI oturumu, fiziksel ekran/klavye, Godot 4 PNG doğrulaması ve başarı ölçümlerinin kabulüdür. Mevcut yüzeyler üzerinde yürütülür; test, telemetri veya kabul yönetimi için ayrı ürün ekranı yoktur. Paper çizimleri kabul kanıtı yerine geçmez.

## MVP 1 kapsamı dışı

Animasyon zaman çizgisi, sheet/tileset, UI kit, katmanlar, maskeli düzenleme, learned SR, proje canvas’ı, ihtiyaç listesi, çoklu stil profilleri, reçeteler, ajan asistanı, Version History, Delivery Status, toplu export ve Godot teslimi MVP 1’in ekran planı dışındadır. Önceki Revision’a erişim ve Export kaynağını gösterme MVP 1’in kimlik sözleşmesine dahildir. Landing page, bulut hesabı/senkronizasyon ve Windows dağıtımı da MVP 1 kapsamı dışındadır.
