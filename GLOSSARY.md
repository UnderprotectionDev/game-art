# GameArtCraft

2D oyun görsellerini üretme, oyuna hazır hâle getirme, düzenleme ve proje bazında yönetme alanının ortak dili. İngilizce terimler kod ve dokümantasyon için kanonik adlardır; parantezli Türkçe karşılıklar PRD ve kullanıcı arayüzündeki anlamlarını gösterir.

## Language

### Proje ve sanat yönü

**Project** (Proje):
Bir oyuna ait görsellerin, sanat yönünün, üretim geçmişinin ve teslimlerin oluşturduğu çalışma kapsamı.
_Avoid_: Workspace (ayrı bir domain nesnesi anlamında), Game

**Style Profile** (Stil profili):
Birlikte tutarlı görünmesi istenen görseller için isteğe bağlı kurallar, palet ve görsel referanslar bütünü.
_Avoid_: Model, Preset, Theme

**Palette** (Palet):
Görsellerde kullanılmak üzere seçilmiş renkler kümesi.

**Palette Lock** (Palet kilidi):
Bir görselin saydam olmayan renklerini seçili paletle sınırlandıran teknik kısıt; yalnızca stil önerisi değildir.

**Reference** (Referans):
Bir üretim işine karakter, stil, poz veya kompozisyon gibi bir amaçla verilen örnek görsel; kendiliğinden yeni asset sayılmaz.

**Reference Set** (Referans seti):
Belirli bir amaçla tekrar kullanılmak üzere gruplanmış referanslar.

**Generation Preset** (Üretim preseti):
Tekrar kullanılabilir üretim ayarları bütünü; stil profilinden ve çok adımlı reçeteden farklıdır.

**Design Document** (Tasarım dokümanı):
Oyunun görsel yönünü, içerik gereksinimlerini ve asset ihtiyaçlarının bağlamını anlatan proje belgesi.
_Avoid_: Asset Task List

**Project Canvas** (Proje canvas’ı):
Proje dokümanları, görselleri, referansları ve ihtiyaçları arasındaki ilişkilerin görsel çalışma alanı.
_Avoid_: Recipe (üretim akışı anlamında)

**Project Memory** (Proje hafızası):
İlgili üretim işlerinde kullanılabilecek proje kuralları ve bağlamı.

**Asset Task List** (Asset ihtiyaç listesi):
Bir projede karşılanması gereken görsel ihtiyaçlarının ve bu ihtiyaçların durumunun takip edildiği liste.
_Avoid_: Library, Job Queue

**Asset Task** (Asset ihtiyacı):
Tasarım dokümanından veya kullanıcıdan gelen, karşılanması gereken bir görsel ihtiyacı; bir üretim işi veya mevcut asset'in kendisi değildir.
_Avoid_: Generation Job

### Görseller ve yaşam döngüsü

**Source** (Kaynak):
AI üretiminden alınan veya kullanıcıdan içe aktarılan özgün görsel; kendisinden türetilen sonuçların düzenlemeleriyle değişmez.
_Avoid_: Candidate, Asset

**Action ID** (İşlem kimliği):
Yanıtı kaybolan PNG içe alma, yerel düzenleme, Palette veya Referans seti oluşturma isteğini yayımlanmış sonucuyla eşleştiren UUID.

**Candidate** (Aday):
Bir üretimden, içe aktarımdan veya düzenlemeden elde edilen, kullanıcı onayını bekleyen görsel sonuç. Özgün kaynak ve yerel düzeltmeleriyle hazırlanmış onay önizlemesi birbirinden ayırt edilir.
_Avoid_: Approved Asset, Revision

**Set Aside** (Kenara ayrılmış):
İncelenmiş ama şimdilik istenmeyen Candidate’ın durumu; dosyası ve kaydı yerinde kalır, incelemeye geri alınabilir veya onaylanabilir.
_Avoid_: Deleted, Rejected, Trashed

**Asset**:
Kullanıcının onayladığı, oyunda bağımsız kullanılabilecek tekil veya bileşik görsel öğenin kalıcı kimliği; yeni poz veya ayrı kullanılacak renk varyantı başka bir asset sayılır.
_Avoid_: Candidate, Export

**Revision** (Revizyon):
Aynı Asset kimliğine ait, onaylanmış ve değişmez görsel durum. Aynı asset'in kılıç ucu temizliği gibi düzeltmeleri yeni bir revizyon olabilir.
_Avoid_: Variant, Candidate, File Version

**Variant** (Varyant):
Mevcut bir asset'ten türetilen ve onunla birlikte bağımsız kullanılmak üzere oluşturulmuş alternatif görsel.
_Avoid_: Revision

**Lineage** (Soy ağacı):
Bir görselin kaynakları, kullanılan referansları ve türetildiği önceki sonuçlarla ilişkilerinin bütünü.
_Avoid_: Revision History (tek başına)

**Library** (Kütüphane):
Projenin asset'lerine, adaylarına ve üretim geçmişine erişim sağlayan koleksiyon.
_Avoid_: Asset Task List

**Target Size** (Hedef ölçü):
Kaynak veya sağlayıcının üretim çözünürlüğünden bağımsız olarak, hazırlanacak görsel için istenen piksel boyutları.

**Godot Target** (Godot hedefi):
Bir Project için bir kez seçilen Godot projesinin kökü. Onaylı teslimler bu kökteki sabit `res://gameartcraft` klasörüne yazılır.
_Avoid_: Export folder, Target Size

**Export** (Dışa aktarım):
Belirli bir onaylı revizyondan (bileşik teslimde seçilen onaylı revizyonlardan), belirli bir teslim hedefi ve formatı için üretilen çıktı; asset'in kendisi değildir.
_Avoid_: Source, Revision

**Asset Manifest** (Asset manifesti):
Bir UI kit’in teslim edilmiş onaylı görsellerini Godot projesindeki dosya yollarıyla eşleyen, oyunun okuduğu JSON dosyası. Generation Record ve Lineage’dan ayrıdır.

**Delivery Status** (Teslim durumu):
Onaylı asset’in hedef oyun projesine teslim edilip edilmediğini gösteren durum; içerik onayı ve dışa aktarım ile aynı kavram değildir.
_Avoid_: Approval, Export

### Üretim ve otomasyon

**Generation Job** (Üretim işi):
Kullanıcının belirli girdilerle talep ettiği, bir veya birden fazla aday hedefleyen AI üretim veya düzenleme işi.
_Avoid_: Generation Attempt, Asset Task

**Candidate Slot** (Aday sırası):
Bir Generation Job içinde istenen adaylardan birinin sonuç hedefi; başarısız denemeleri ve başarılı sonucunu aynı hedef altında ilişkilendirir.
_Avoid_: Candidate (henüz sonuç oluşmamışken)

**Generation Attempt** (Üretim denemesi):
Bir Candidate Slot’a ait tek AI üretim denemesi; yeniden deneme aynı Generation Job ve slota bağlı yeni bir denemedir. Doğrulanmış görsel çıktısının bulunması ile denemenin başarıyla sonlanması ayrı sonuçlardır.
_Avoid_: Generation Job, Retry (işin kimliği anlamında)

**Generation Record** (Üretim kaydı):
Bir sonucun hangi girdiler, prompt, ayarlar ve Generation Attempt ile elde edildiğini açıklayan geçmiş kaydı. İstenen ayarlar ve gerçekten doğrulanan sonuçlar birbirinden ayrıdır; bilinmeyen sağlayıcı değerleri tahmin edilmez.
_Avoid_: Job State

**Local Seed** (Yerel seed):
Aynı kayıtlı kaynak, seçim ve yerel işlem tarifiyle tekrar edilebilir renk veya malzeme varyasyonu oluşturan başlangıç değeridir; yeni AI çiziminin kimliğini veya sonucunu belirlemez.
_Avoid_: AI Seed, Model Seed

**Recipe** (Reçete):
Tekrar kullanılabilir üretim ve düzenleme adımları, bağımlılıkları ve değiştirilebilir girdilerinin tanımı.
_Avoid_: Recipe Run, Generation Preset

**Recipe Run** (Reçete çalıştırması):
Bir reçetenin seçilmiş girdilerle yürütülen tek çalıştırması; kendi işleri ve ara sonuçları vardır.
_Avoid_: Recipe, Generation Job

### Animasyon ve bileşik görseller

**Character Card** (Karakter kartı):
Aynı karaktere ait bağımsız asset'leri, görünümleri, pozları, hareketleri ve ekipmanı bir araya getiren konu kaydı.
_Avoid_: Asset (tek bir görsel anlamında)

**Direction View** (Yön görünümü):
Karakterin tek bir yöne bakan, kendi onayı olan statik görseli; animasyon içermez.
_Avoid_: Camera Angle, Pose

**Facing** (Bakış yönü):
Karakterin ekranda baktığı yön. Güney oyuncuya bakar; sekiz yön vardır.
_Avoid_: Camera Angle

**Camera Angle** (Kamera açısı):
Oyun kamerasının karaktere baktığı yükseklik. Karakterin bütün yönlerinde aynı kalır.
_Avoid_: Facing, Direction

**Animation Clip** (Animasyon klibi):
Bir hareketi veya UI animasyonunu temsil eden sıralı kareler ve oynatma süreleri bütünü.
_Avoid_: Sprite Sheet, Video

**Reskin** (Yeniden giydirme):
Onaylı bir Animation Clip'in hareketiyle başka bir karakter için yeni klip üretme; kaynak klip değişmez.
_Avoid_: Retargeting, Motion Transfer

**Frame** (Kare):
Bir animasyon klibindeki tek görsel durum; klipte kendine ait sıra ve süreye sahiptir.

**Pivot** (Pivot):
Bir görsel veya animasyon karesinin hizalanmasında kullanılan konum referansı.

**Ground Line** (Ayak çizgisi):
Bir klipte yere basan bütün karelerin ayaklarının durduğu ortak yatay çizgi.
_Avoid_: Baseline

**Root Offset**:
Bir karenin ayaklarının ayak çizgisinden bilerek ne kadar yukarıda duracağını söyleyen piksel değeri.

**Nine-Slice Margins** (Dilim payları):
Onaylı bir UI kit Revision'ının dört köşesini kenarlardan ayıran piksel değerleri ve köşeler arasının doldurma yöntemi. Revision'a bağlı ayrı kayıttır, PNG'yi değiştirmez.
_Avoid_: Padding, Border, Safe Area

**Working Edit** (Çalışma düzenlemesi):
Bir klipte kaydedilmiş ama henüz yeni bir Revision olarak onaylanmamış değişiklikler.
_Avoid_: Draft, Revision

**Sprite Sheet**:
Sprite'ların veya animasyon karelerinin tek görselde düzenlenmiş hâli; klibin zamanlama bilgisiyle aynı kavram değildir.

**Tileset**:
Bir oyun çevresinin tekrar kullanılabilir tile parçaları ile bunların yerleşim ilişkileri bütünü.

**Terrain Transition** (Arazi geçişi):
İki arazi türünün ortak sınırında uyumlu birleşmesi için tasarlanmış tile parçaları.

**Seamless Texture** (Kesintisiz doku):
Yatay ve dikey tekrarlandığında karşılıklı kenarları görünür bir dikiş oluşturmadan birleşen görsel.

**UI Kit** (Arayüz seti):
Birlikte kullanılmak üzere aynı görsel dilde hazırlanmış yazısız arayüz parçaları. Her parça ve düğme durumu ayrı onaylanır.

**State Image** (Durum görseli):
Bir arayüz öğesinin belirli bir durumunda gösterilen görsel. Aynı durum için üretilen alternatifler o durumun adaylarıdır.

**Godot Theme** (Godot teması):
Onaylı arayüz görsellerini Godot kontrollerinin stil ve durumlarına bağlayan Theme kaynağı.

**VFX Clip** (Görsel efekt klibi):
Bir görsel efektin zamanlanmış karelerini ve oynatma biçimini taşıyan Animation Clip. Kar ve mağara önizlemelerinde aynı kareler kullanılır.

**VFX Component** (Efekt parçası):
Başka bir efekt üretiminde yeniden kullanılabilen görsel öğe.

**Parallax Layer** (Parallax katmanı):
Arka plan kompozisyonunun ayrı hareket hızıyla gösterilen görsel parçalarından biri.
