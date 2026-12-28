# 17 — Library and Generation History

## Problem Statement

Galeride gördüğüm şövalyenin kaynağını ve hangi ayarlarla üretildiğini bulmam gerekiyor.

## Solution

Kullanıcı adayları ve onaylı asset’leri ayrıştırarak galeride bulur, arar, etiketler ve üretim geçmişi ile Lineage bilgilerini inceler. Görsel ve yanındaki sürümlü Generation Record proje klasörüyle taşınır.

## User Stories

1. Oyun geliştiricisi olarak görselle kaydını birlikte taşımak istiyorum. Böylece üretim bilgisine başka konumda erişebilirim.
2. Oyun geliştiricisi olarak adayları onaylılardan ayırmak istiyorum. Böylece hangi görselleri kullanabileceğimi bilebilirim.
3. Oyun geliştiricisi olarak etikete göre aramak istiyorum. Böylece istediğim şövalyeyi bulabilirim.
4. Oyun geliştiricisi olarak kaynak ilişkisini incelemek istiyorum. Böylece adayın hangi çalışmadan türediğini anlayabilirim.

## Implementation Decisions

### Store the Image and Generation Record in the Project Folder

Görselin yanında taşınabilir sürümlü JSON Generation Record tutulur; geçici sağlayıcı URL'si nihai yerel kayıt değildir.

Görsel ve yanındaki sürümlü üretim kaydı Finder'da proje klasöründe görünür ve klasörle taşınabilir.

### Browse the Project Gallery

Katalog yeniden açılışta proje dosyalarını ve görünür aday/onay ayrımını sunar; dosyalardan gerektiğinde yeniden kurulabilir.

Yeniden açılan projede adaylar ve onaylı asset’ler ayrı görünür.

Bir görselden arka arkaya yapılan yerel düzenlemeler tek kartta toplanır: kart en yeni sonuçtur, girdileri inspector'da **Earlier steps** altında açılabilir. Aynı adımdan iki farklı düzenleme yapıldıysa ikisi de kart olur. AI adayı her zaman kendi kartını korur. Sayaçlar görünen kartları sayar. Aramada eşleşen önceki adım, ait olduğu kartı bulur.

Kart başlığı kaynağın adını ve son işlemi söyler (ör. `01-fener-bekcisi · 64×64 grid`). Dosya adı olmayan eski içe almalar kısa kimliğiyle görünür.

**Imported PNGs** içe alınan bütün görselleri gösterir: **Not used yet**, **Newest: 64×64 grid** veya **Used in …**. Sonucu olan içe almanın ana eylemi en yeni sonucu veya Asset'i açar; inspector sonuçları **Made from this PNG** altında listeler ve özgün görseli yeniden düzenlemeyi (**Edit original**) ikincil eylem olarak tutar. Dosyası bozuk bir sonuçta da **Edit original** sunulur. İçe almalar ve Candidate'lar her zaman kart olarak görünür, bu yüzden bu iki görünümde **Shelves / List** seçimi yoktur. Onay bekleyen içe alma ayrıca **Candidates** altında kalır.

Candidate inspector'ında bir ana eylem ve en çok bir ikincil düzenleme eylemi bulunur. Detay, karta çift tıklama, Enter veya **Record** şeridiyle açılır. Lineage şeridi Source'tan en yeni adıma doğru okunur; ara adımlar **…** olur, en yeni adım her zaman görünür.

Editor'dan dönüşte oturumda onaylanan Asset **All assets** içinde seçilir. Onay yoksa editor'da en son görünen sonuç **Candidates** içinde seçilir. **Undo** ile geri dönülen sonuç daha yeni bir sonucun girdisi olsa da kendi kartını alır.

Boş görünüm, sonuçların nerede olduğunu söyler ve oraya götürür. Başarısız slot notu yalnız böyle bir slot varken görünür.

### Onaysız sonucu kaldırma

Kullanıcı içe alınan veya yerel bir onaysız sonucu inspector'dan kaldırır. Başka hiçbir sonucun ve onaylı Revision'ın kullanmadığı önceki adımlar da birlikte gider. Tek sonuç hemen kalkar, birden çok sonuç için sayıyı gösteren onay istenir. Bildirimdeki **Undo** hepsini aynı kimlik ve içerikle geri getirir.

Dosyalar proje klasöründe `trash/<kimlik>/` altına taşınır ve oradan geri alınır; uygulama onları kalıcı olarak silmez. AI adayı, onaylı Revision'ın kullandığı Source veya sonuç ve başka bir sonucun girdisi kaldırılamaz. Sonuçları duran bir içe alma, neden kaldırılamadığını yazar ve **Remove its N results first** ile en yeni sonucunu seçer. Çöp kutusu görünümü ve saklama süresi MVP 4'tedir.

Açılışta önce proje manifesti ve yazma kilidi doğrulanır. Ardından yalnız proje kimliği ve dosya özeti eşleşen kaldırma günlüğü yarım kalan taşımayı tamamlar. Undo sırasında yazma hatası olursa bildirim, başarılı olana veya kapatılana kadar **Undo** düğmesiyle açık kalır. Günlükteki tüm sonuçların Source, sonuç ve varsa eşik öncesi PNG dosyaları bulundukları yerde doğrulanır. Eksik ya da hasarlı PNG varsa günlük ve klasörler korunur, proje açılabilir ve özgün dosya geri konduğunda Undo yeniden denenebilir. Sahipliği doğrulanamayan çöp kutusu girdileri korunur. Kaldırılan sonuçların kimlikleri, Undo tamamlanana kadar yeni yayınlara kapalıdır.

### Search, Tag, and Filter Assets

Ayşe onayladığı şövalyeyi proje galerisi içinde arar, etiketler ve etikete göre görünümü daraltır.

Kullanıcı asset'leri arar, etiketler ve etikete göre filtreler.

### Inspect Generation Details and Lineage

Kullanıcı prompt, ayarlar, kullanılan referans ve kaynak görselin ilişkisini inceleyerek yeni çalışmanın nereden geldiğini anlayabilir.

Seçilen asset'in prompt'u, ayarları ve kaynağı görünür.

### Uygulama kuralları

Generation Record, taşınabilir sürümlü kayıt sözleşmesinin sahibidir. 05 ve 06 ilk kullanımda bu sözleşmeyi uygular; 15 yerel işlem alanlarını kullanır, 17 üretim/yerel kayıtlarının kalıcı saklanmasını ve yeniden açılmasını sınar. Bu tanım ileri ticket’a çalışma bağımlılığı oluşturmaz. Birebir eski görsel gerekiyorsa kaydedilmiş Source/Revision kullanılır; AI yeniden çağrılmaz. Kaynak ve kayıt birlikte taşınabilir.

### Generation Record sözleşmesi

Tek sürümlü kayıt biçimi, üretim ve yerel türetme için ayırt edilebilir kayıt türleri kullanır. İçe alma kaydı isteğe bağlı olarak dosya adını, modu ve seçilen sprite ölçüsünü taşır. Ortak alanlar: şema sürümü, sonuç ve Source kimliği, varsa Asset/Revision kimliği, bağlı kaynak ve soy ilişkisi, proje göreli dosya yolu, gerçek PNG genişlik/yükseklik, alfa durumu, SHA-256; kullanıcı tarafından seçilen Target Size gerçek Source ölçüsünden ayrıdır. İsteğe bağlı `createdAt` (RFC 3339, UTC), içe alma, yerel sonuç ve onay yayınında yazılır ve listeleme sırasını belirler; alanı olmayan eski kayıtlar geçerlidir ve sona sıralanır.

AI kaydı (Candidate henüz onaylanmamışsa Asset/Revision alanı boş; saf içe alımda AI kimliği yoktur): Generation Job, Candidate Slot, Generation Attempt ve varsa thread/turn/araç kimliği; gerçek sağlayıcı/binary/protokol sürümü, prompt, istenen ayarlar, gönderilen ayarlar, doğrulanabilen gerçekleşen ayarlar, referans rolü/kaynak sürümü/girdi SHA-256 ve gerçekten kullanılan referanslar yalnız sağlayıcı bildirdiyse; bildirilmediyse doğrulanamadı. Desteksiz alanlar null/kullanılamaz; doğrulanmış PNG durumu ile turn terminal durumu, hata nedeni ve kullanıcı onayı ayrı alanlardır.

Yerel kayıt: kaynak ve seçim/maske kimliği ve hash’i, açık renk eşlemesi veya malzeme/işlem kimliği, parametreler, varsa kanonik ondalık uint64 Local Seed, algoritma sürümü ve çıktı hash’i. Saf yerel işlem için AI Attempt uydurulmaz. Aynı Source/maske/parametre/sürümle tekrar eşit RGBA; kayıtlı dosyanın byte-exact tekrarı yeniden kullanım, yeni AI çizimi değildir. Şema doğrulama, proje dışı yol reddi ve bilinmeyen alanların sessizce başarı diye yorumlanmaması gerekir. Günlük cihazdaki iş durumunun, Generation Record taşınabilir sonuç geçmişinin sahibidir; yeniden açılışta hash ve kimliklerle uzlaştırılır.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Proje kapatıp açıldıktan sonra şövalye ve üretim kaydı bulunur; etiketle filtrelenir ve kaynak ilişkisi okunur. Katalog yeniden kurulduğunda dosya ve kayıtlar erişilebilir kalır.

- Düzenleme zinciri tek kart olarak görünür; kaldırma sonrası **Undo** aynı dosyaları byte byte geri getirir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `library` ve `storage/catalog` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Yerel dosyalar ve sürümlü JSON esas kayıttır; arama indeksi yeniden oluşturulabilir SQLite kataloğudur. Asset ihtiyaç listesi ve bekleyen iş kuyruğu kütüphane değildir.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Store the Image and Generation Record in the Project Folder](tickets/01-store-the-image-and-generation-record-in-the-project-folder.md)
- [02 — Browse the Project Gallery](tickets/02-browse-the-project-gallery.md)
- [03 — Search, Tag, and Filter Assets](tickets/03-search-tag-and-filter-assets.md)
- [04 — Inspect Generation Details and Lineage](tickets/04-inspect-generation-details-and-lineage.md)
