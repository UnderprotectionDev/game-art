# PRD 2 — MVP 2

## Amaç

MVP'nin üret, düzelt ve dışa aktar döngüsünü bütün 2D sanat türlerine, animasyona, proje hafızasına, otomasyona ve oyun motoru çıktılarına genişletmek.

Önkoşul: [PRD 1 — MVP](1-mvp.md) tamamlanmış olmalıdır. Geliştirme teslim dilimleriyle ilerler ([karar](decisions.md)). İlk dilimin sonunda Ayşe şövalyenin yürüyüşünü üretir, oynatıp hizalar, sprite sheet alır ve Godot 4’te klibi elle kurmadan oynatır. İkinci dilimde tileset, dikiş önizlemesi ve arazi geçişleri gelir. Üçüncü dilim karakteri genişletme ve tutarlılıktır: referans setleri, karakter kartı, aynı stilde goblin, 4/8 yön ve şövalyenin görsel kareleriyle goblin yürüyüşünü yeniden üretme. Dördüncü dilim UI ve VFX’tir. Proje hafızası, otomasyon ve diğer gruplar sonraki dilimlerdedir.

"Yerel işleme" notu, özelliğin GPT Image'a ek olarak yerel bir işleme altyapısı gerektirdiğini belirtir. [2D teknik sonuçları](../references/ai-access-validation.md#kalıcı-teknik-sonuçlar) örnek teknik yöntemleri kanıtladı; ürün kabulü bu aşamada yapılır. 64×64 öncelikli pixel art için native 2K/4K gerekmez, HD kapsamı korunur.

## Kapsam

Kimlikler [özellik havuzundaki](../references/feature-catalog.md) maddelere karşılık gelir. Havuzda karşılığı olmayan maddeler "kullanıcı kararı" olarak işaretlidir.

### Üretim

**Sanat türleri**

| Özellik | Kimlik | Not |
| --- | --- | --- |
| Konsept art ve key art | GEN-006 | |
| UI kit | GEN-007 | |
| VFX | GEN-008 | |
| Çevre ve arka plan | GEN-009 | |
| Tileset ve seamless doku | GEN-010 | Yerel işleme |
| Pixel font | GEN-011 | Yerel işleme |
| Aksesuar ve giysi katmanları | GEN-018 | Yerel işleme |
| Tekrar kullanılabilir VFX parçaları | GEN-019 | |
| Birinci şahıs el ve tutulan nesne | GEN-021 | |
| Oda ve modüler bina kitleri | GEN-022 | |
| Portre ve ifade seti | GEN-023 | |
| Bağlantılı arazi geçişleri | EDIT-021 | Yerel işleme |

**Kontroller**

| Özellik | Kimlik | Not |
| --- | --- | --- |
| Eskizden üretim | GEN-003 | |
| Görünüm ve yön | GEN-013 | |
| Varyant ve reskin | GEN-014 | |
| Paket üretimi | GEN-015 | |
| Prompt iyileştirme ve istenmeyen öğeler | GEN-024 | İstenmeyen öğeler [prompta dönüştürülür](decisions.md) |
| Kalite seviyesi | GEN-025 | Native seçici kapalı; ayrı yerel iyileştirme |
| Eşya ve karakter birleştirme | GEN-027 | |
| Aşamalı üretim | GEN-028 | Native partial kapalı; gerçek iş/araç olayları ve final |

### Animasyon

| Özellik | Kimlik |
| --- | --- |
| Hareket presetleri | ANI-001 |
| Serbest animasyon promptu | ANI-002 |
| Anahtar kare ve kare promptu | ANI-005 |
| Çok yönlü animasyon | ANI-007 |
| Kare seçimi ve sıralama | ANI-008 |
| Timeline ve onion skin | ANI-009 |
| Oynatma ve döngü | ANI-010 |
| Kare hizalama ve pivot | ANI-011 |
| Sprite sheet | ANI-012 |
| Hareket paketleri | ANI-017 |
| Videodan sprite sheet | ANI-018 |
| Animasyon reskin (mevcut görsel kareler ve hareket tarifiyle yeniden üretim) | ANI-019 |
| UI animasyonu | ANI-020 |

### Düzenleme

**AI ile**

| Özellik | Kimlik | Not |
| --- | --- | --- |
| Maskeli bölge düzenleme | EDIT-002 | Yerel birleştirme; native mask kapalı |
| Tuval genişletme | EDIT-004 | |
| Katmanlara ayırma | EDIT-006 | Yerel işleme |
| AI ile büyütme | EDIT-009 | |
| Işık değiştirme | EDIT-019 | |
| Görseldeki metni düzenleme | EDIT-028 | |
| Onarım ve gürültü temizleme | EDIT-030 | |

**Yerel araçlar**

| Özellik | Kimlik |
| --- | --- |
| Sheet dilimleme | EDIT-011 |
| Yazısız 9-slice panel ve örnek metinle önizleme | EDIT-012 |
| Tile önizleme | EDIT-013 |
| Kaynağı değişmiş geçiş atlaslarını gösterme | EDIT-020 |
| İki proje zemini üzerinde yarı saydam efekt ve renk saçağı kontrolü | EDIT-026 |
| Parallax önizlemesinde tek katmanı değiştirme | EDIT-015 |
| Kalite kontrolü | EDIT-016 |
| MVP 2’de eklenen yerel araçların çevrimdışı çalışması (MVP’de temel araçlar zaten çevrimdışı) | EDIT-017 |
| Kontur, gölge ve dithering | EDIT-024 |

### Second Brain

| Özellik | Kimlik |
| --- | --- |
| Stil ve içerik referans setleri | CTX-003 |
| Üretim presetleri | CTX-007 |
| Tasarım dokümanı | CTX-008 |
| Dokümandan asset listesi | CTX-009 |
| Proje canvas'ı | CTX-010 |
| Karakter kartı | CTX-011 |
| Proje hafızası ve kurallar | CTX-012 |
| Çoklu stil profili ve temaya atama | Kullanıcı kararı |

### Kütüphane

| Özellik | Kimlik |
| --- | --- |
| Asset'i birden çok projede kullanma | LIB-003 |
| Ayarları yeniden kullanma | LIB-005 |
| Sürüm geçmişi | LIB-006 |
| Çöp kutusu | LIB-008 |
| Teslim durumu | LIB-012 |
| Saklama ve temizlik | LIB-013 |
| Projeye ek klasör bağlama ve kataloglama (MVP’de tekil PNG içe aktarma) | LIB-014 |

### Otomasyon

| Özellik | Kimlik |
| --- | --- |
| Üretim reçeteleri, hazır reçeteler ve seçilen girdilerle çalıştırma formu | JOB-004 |
| Yarım kalan reçeteye geçerli ara çıktılardan devam etme | JOB-003 |
| Görsel workflow editörü | JOB-005 |
| İş bağımlılıkları | JOB-010 |
| Ara adım onayı | JOB-011 |
| Toplu ve koşullu akış | JOB-012 |
| AI sohbet asistanı | JOB-019 |

### Dışa aktarım

| Özellik | Kimlik | Not |
| --- | --- | --- |
| GIF, WebP ve video | EXP-002 | |
| Sprite atlas ve JSON | EXP-003 | |
| Aseprite | EXP-004 | |
| Oyun motoru çıktıları | EXP-005 | İlk motor Godot 4 |
| Asset manifesti | EXP-006 | |
| MCP, REST, SDK ve CLI | EXP-007 | |
| Katmanlı teslim (PSD) | EXP-010 | Yerel işleme |
| Dosya adlandırma şablonları | EXP-013 | |
| PNG kare dizisi | EXP-017 | |
| Toplu dışa aktarma | LIB-009 | |

## Senaryo

Bu senaryo MVP 2'nin kabul testidir. [MVP senaryosunun](1-mvp.md#senaryo) devamıdır: Ayşe'nin projesi, "Alevli" stil profili ve onaylı şövalyesi hazırdır.

1. **Proje hafızası.**
   - Harici diskteki 600 çizimlik arşivi ek klasör olarak bağlar. Uygulama arşivi yerinde tarar.
   - Oyun fikrini tasarım dokümanına yazar; uygulama bundan durum takipli bir asset listesi çıkarır. Listede goblin yürüyüşü ve saldırısı istenir. Uygulama ek klasördeki farklı klasörlerde aynı adı taşıyan iki klibi yürüyüş için aday gösterir. Ayşe klasör yollarını görür, klipleri oynatır ve uygun yürüyüşü onaylayıp işe bağlar. Arşivden yalnız seçilen sürüm projeye alınır. Harici diski çıkardığında onaylı yürüyüşü projeden oynatabilir. Diğer adayın kayıtlı kaynak yolu ve kaynağa erişilemediği görünür. Yalnız saldırı üretim bekler. Ayşe üretimi listeden başlatır.
   - Referanslarını, notlarını ve görsellerini proje canvas'ında birbirine bağlar.
   - "Buz" adında ikinci bir stil profili oluşturur; iki profili ayrı tema koleksiyonlarına varsayılan olarak atar.
   - Beğendiği görselleri "stil" ve "poz" referansı olarak saklar. Proje hafızası "karakterler 3/4 açıdan çizilir" gibi kuralları hatırlar.
2. **Üretim kontrolleri.**
   - Yeni bir poz için eski zırh çizimini seçer. Üretim ekranında çizimin sürümünü ve “karakterler 3/4 açıdan çizilir” kuralını görür. Kuralı yalnız bu işten çıkarır. Bağlamadığı hikâye notu listeye girmez. Üretimden sonra sonucu yeniden açtığında kayıtta kullandığı çizimin sürümü görünür. Projedeki açı kuralı sonraki işler için kullanılabilir.
   - Prompt iyileştirme tarifini zenginleştirir. "Kask olmasın" gibi istenmeyen öğeleri belirtir.
   - Mevcut App-server yolunda native kalite ve ara görseller kullanılamaz; Ayşe normal üretimi başlatır, gerçek iş/araç durumunu ve hazır final PNG’yi görür. İsterse ayrı taslak/refine işini kendisi açar; native kalite veya partial olarak gösterilmez.
   - Ayşe 32×32 şövalyenin miğferini seçer. Mevcut App-server’da native maske kullanılamazdır; destek gelecekte doğrulanırsa native yeniden üretim aynı RGBA koruma ölçütüne tabi olur. Tam görseli prompt ile düzenleme ayrı işlemdir; yerel maskeli birleştirme hizalanmış adayın seçili piksellerini kullanır, seçim dışı RGBA korunur. RGB-only profilde alfa değişmez, aday uyumsuzsa işlem reddedilir. Ayşe düzenlenmiş adayı onayladıktan sonra yerel kontur ve gölge ekler.
3. **Karakteri genişletme.**
   - Saldırı pozu için onaylı şövalyeyi karakter referansı, ikinci bir çizimi poz referansı olarak seçer. Tek görsel desteklenen durumda, üretimden önce gönderilecek görselin varsayılan olarak şövalye olduğunu görür. Seçimi değiştirebilir. Şövalyeyi tutar, pozu metinle tarif eder ve çıkan adayı karakterin görünümü ve saldırı pozu açısından inceler.
   - Aynı stilde bir goblin ve kâğıt eskizinden bir köylü üretir.
   - Şövalyenin 4 ve 8 yönlü görünümlerini, portresini ve yüz ifadelerini üretir.
   - Hizalı bir pelerin katmanı ve kış versiyonu üretir.
   - Ayrı üretilmiş kılıcı şövalyenin eline yerleştirir. Hepsi şövalyenin karakter kartında toplanır.
   - Ayarlarını "32px kahraman" preseti olarak kaydeder.
4. **Animasyon.**
   - Hazır "yürüme" hareketini seçer ya da kendi hareketini tarif eder. Anahtar kareleri belirler ve tek bir kareyi yeniden üretir.
   - Yürümeyi 8 yön için üretir. Karakter kartında aynı kamera açısından sekiz yönü birlikte inceler. Yandan görünen kuzeybatı yürüyüşünü reddeder ve yalnız o yönü yeniden ister. Teslimde diğer yedi onaylı yön korunur. Godot’da sekiz yön tek `SpriteFrames` dosyasında `walk_n`, `walk_ne` … `walk_nw` adlarıyla gelir. Yeniden teslimde yalnız `walk_nw` değişir.
   - Şövalye yürürken pelerini açıp kapatır. Ayrı pelerin sheet’i gövdeyle aynı hücre düzeninde oynar. Her karede omuza oturur, kol öne geldiğinde pelerin kolu örtmez.
   - Üç yürüyüş adayında olası takılma işaretlerini inceler, son kare ile ilk kareyi yan yana karşılaştırıp geçişi oynatır ve oyuna alacağı adayı kendisi seçer.
   - Kareleri siler ve sıralar. Zaman çizelgesinde süreleri ayarlar, onion skin ile komşu kareleri görür.
   - Bozuk bir kareyi gizler, ayağın yere bastığı kareyi komşu karenin iki katı süreyle gösterir. Döngüde oynatır, pivot ile ayak hizasını sabitler, sprite sheet oluşturur.
   - Yürüyüş ve saldırıyı art arda izler. Saldırıda şövalyenin gövdesi büyüdüğü için o klibin ölçeğini ve ayak hizasını yürüyüşle karşılaştırarak düzeltir. İki klibi ortak hücre ölçüsüyle "şövalye paketi"nde toplar, şövalyenin yürüyüş karelerini görsel referans, hareketini de metin tarifi olarak kullanıp goblin için ayrı bir animasyon oluşturur (ANI-019). Birden fazla görsel girdi desteklenmiyorsa gönderilecek tek referansı seçer ve hareketi metinle tarif eder. İskelet veya özel hareket aktarımı modeli kullanılmaz; sonucu oynatıp kendisi değerlendirir.
   - Kendi çektiği bir videoyu sprite sheet'e çevirir. Altın ikonuna parlama animasyonu ekler.
5. **Dünya.**
   - Konsept art ve orman arka planı üretir. Orman arka planını ağaç, dağ ve gökyüzü katmanlarına ayırır. Kamerayı sağa kaydırınca ağacın arkasından dağdaki boşluk görünür. Ayşe o konumda yalnız dağ katmanını düzeltilmiş sürümüyle değiştirir. Aynı kaydırmayı aynı hızlarla tekrarladığında boşluğun kapandığını görür. Teslimde ağaç ve gökyüzü PNG’leri onayladığı dosyalarla birebir aynıdır. Teslimde üç katmanı, katman sırasını ve önizlemedeki kaydırma oranlarını taşıyan bir Godot `Parallax2D` sahnesi gelir. Ayşe sahneyi seviyesine ekler; kamera kaydığında hızları yeniden ayarlamadan önizlemedeki görüntüyü görür. Dağ katmanı değiştiğinde sahne korunur.
   - Tuvali genişletir, ışığı akşam ışığına çevirir.
   - Platformer tileset'i üretir, dikişleri önizlemede kontrol eder, arazi geçişlerini uyumlu hâle getirir. Teslimde atlasla birlikte arazi kuralları tanımlı bir Godot `TileSet` dosyası gelir. Ayşe Godot’da arazi fırçasıyla zemini boyar; tile’lara komşuluk kuralını elle işaretlemeden geçişler yerleşir.
   - Çim–toprak ve taş–kar atlaslarını hazırladıktan sonra çim PNG’sini aynı yolda koyu renkli sürümüyle değiştirir. Projeyi yeniden açtığında yalnız çim–toprak atlasının eski kaynağı kullandığını görür. Bu atlası yeniden hazırlar, koyu çimin toprakla birleştiği kenarı önizler ve oyuna aktarır. Godot’da aynı `TileSet` güncellenmiştir; önceden boyadığı harita yerinde kalır ve koyu çimle görünür.
   - Modüler oda parçaları üretir.
6. **Arayüz, efekt ve diğerleri.**
   - UI kitindeki yazısız envanter panelinin 9-slice sınırlarını ayarlar. Uygulamada dar paneli “Eşyalar”, geniş paneli “Görev eşyaları” başlığıyla dener. Her iki başlık da çerçevenin içine sığar ve süslü köşeler biçimini korur.
   - Büyü düğmesi için hazır, beklemede ve kullanılamaz durumlarını ister. İlk iki görseli ayrı ayrı onaylayınca üçüncü durum eksik görünür. Yalnız eksik görseli üretip onaylar. Teslim manifestinde üç durumun her birinden ilgili PNG’ye ulaşır. Godot `Theme` dosyasında hazır durumu düğmenin normal görünümüne, kullanılamaz durumu devre dışı görünümüne bağlıdır. Beklemede görseli ayrı PNG ve manifest kaydı olarak gelir; Ayşe onu oyun kodunda gösterir.
   - Efekt parçalarından bir büyü üretir. Aynı kareyi projesindeki kar ve mağara zeminleri üzerinde inceler. Kenara bulaşan arka plan rengini azaltır ve dış halkanın saydamlığını ayarlar. Tek bir şeffaf sprite sheet dışa aktarır. Aynı sheet her iki zeminde oynatıldığında renkli saçak görünmez ve halkanın içinden zemin seçilir.
   - Piksel fontuyla “Görev eşyaları” yazar. Uygulama eksik karakterleri listeler. Ayşe eksik glifleri tamamlayıp cümleyi yeniden okur ve Godot 4’te aynı harflerin doğru gösterildiğini kontrol eder. Font BMFont olarak gelir; “i” ile “m” farklı genişliktedir ve satır uzunluğu uygulamadaki önizlemeyle aynıdır. Birinci şahıs el görünümü de üretir.
   - Tabeladaki yazıyı düzenleyip çevirir. Eski bir çizimi AI ile büyütür ve onarır.
   - Zindan eşyalarını içeren düzensiz sheet üzerinde önerilen kesimleri görür. Şişe ile kopuk parıltısını tek eşya olarak gruplar, bitişik iki eşyanın sınırını elle düzeltir. Parıltının konumu korunmuş şeffaf `iksir.png` ile ayrı `anahtar.png` dosyasını açıp kontrol eder.
7. **Asistan ve otomasyon.**
   - Sohbet asistanına "goblin için de saldırı animasyonu yap" yazar. Asistan işi başlatmaz; saldırı reçetesinin kısa formunu goblin seçili olarak açar. Ayşe gönderilecek referansları ve kuralları görür ve "Başlat"a kendisi basar. İş, formdan başlatılan işlerle aynı kayda düşer.
   - Karmaşık bir iş için uygulamayla gelen "karakter → yürüyüş → sheet" hazır reçetesini kısa formdan çalıştırır; ayrı bir sihirbaz ekranı açmaz.
   - Asistana "sandığa açılma animasyonu yap" yazar. Uygun reçete yoktur. Asistan normal üretim ekranını tarif, sandık referansı ve proje kuralları dolu olarak açar. Ayşe gönderilecek bağlamı görüp üretimi başlatır. Sonucu beğenince zinciri reçete olarak kaydeder.
   - "Karakter üret, arka planı kaldır, sheet yap" zincirini reçete olarak kaydeder.
   - "Karakter bitince animasyonu başlat" bağımlılığını kurar.
   - On eşyalık reçeteyi başlatır. Önce yalnız sandık üretilir. Ayşe sandığı 1:1 görünümde inceler ve teslim PNG’sinden okunan ölçünün 32×32 piksel olduğunu doğrular. Konturu kalın bulup örneği reddeder, ayarı değiştirip yalnız sandığı yeniden dener. Bu sırada diğer dokuz iş kuyrukta onay bekler. Ayşe düzeltilmiş sandığı onayladığında sandık paketin ilk tamamlanmış eşyası sayılır. Kalan dokuz iş onaylanan ayarlarla üretime geçer ve on eşyalık pakette sandık bir kez yer alır.
   - Şövalyenin saldırı karelerini üretme, temizleme ve sheet olarak paketleme adımlarını düğüm editöründe kurup çalıştırır. Çalışan reçeteyi kaydederken formda değiştirilecek alan olarak karakteri, teslim olarak saldırı sheet’ini seçer.
   - Aynı reçetenin kısa formunda goblini seçer. Gönderilecek referansları ve kuralları inceler, gerekirse yalnız bu iş için değiştirip üretimi başlatır.
   - Goblinin temizlenmiş kareleri hazırken sheet paketleme başarısız olur. Ayşe projeyi yeniden açıp reçeteye devam eder. Yalnız paketleme çalışır ve aynı onaylı karelerden `goblin_attack.png` dosyasını alır. Şövalyenin önceki teslimi korunur. Ayşe kayıtlı reçeteyi tekrar açtığında goblin işi için yaptığı seçimlerin reçeteye yazılmadığını görür. Adım sırasını değiştirmek istediğinde düğüm editörünü açar. Yeni bir görünüm istediğinde ayrıca varyant üretimini başlatabilir.
8. **Kütüphane.**
   - Stil panosundaki zırh çizimini aynı dosya yolunda değiştirip projeyi yeniden açar. Eski şövalyenin üretim kaydında o gün kullanılan çizimi ve kuralları görür. Yeni poz için eski sürümlerle devam edebilir veya güncel girdileri seçebilir.
   - Bir düzenlemeyi sürüm geçmişinden geri alır, silineni çöp kutusundan geri getirir.
   - Kırmızı iksirin onaylı revizyonunu ikinci oyununa kopyalamadan bağlar. İlk oyunda kırmızı iksirin kenarındaki bir kalıntıyı temizleyip aynı Asset için yeni bir revizyon onaylar. İkinci oyunu yeniden açtığında önceki kırmızı iksir revizyonunu görür. Temizlenmiş revizyonu inceleyip ikinci oyunu da istediği zaman bu revizyona geçirebilir. Mavi iksir bağımsız bir Asset olarak kalır. Oyuna eklenenleri "teslim edildi" diye işaretler.
   - Aday ve geçici dosyaların ne kadar saklanacağını ayarlar.
9. **Dışa aktarım.**
   - Uygulama önce boyut, saydamlık ve döngü kontrolü yapar.
   - Sprite atlas ve JSON, PNG kare dizisi ve GIF dışa aktarır.
   - Dosyalar şablonla isimlenir (`knight_walk_01.png`); hepsi toplu dışa aktarılır.
   - Projede Godot proje kökünü bir kez seçer. Teslimler bu projedeki sabit bir klasöre yazılır; aday ve geçici dosyalar Godot’nun içe aktarma listesinde görünmez.
   - Yürüyüşü Godot 4’e aktarır. Godot’ya geçtiğinde PNG, atlas ve `SpriteFrames` dosyası projededir; dosya kopyalamadan klibi elle yeniden kurmadan oynatır. Klip `walk` adıyla gelir; basış karesinin göreli süresi komşusunun iki katıdır. Gizlediği kare görünmez, ayak çizgisi önizlemedeki konumunda kalır ve basış karesi komşusunun iki katı süreyle görünür. Yürüyüşten saldırıya geçtiğinde şövalyenin gövde boyu ve yere basan ayağının hizası önizlemeyle eşleşir. Ayşe çarpışma gövdesini Godot’da ayarlar. Ayrıca katmanlı PSD ve tek Aseprite dosyası alır. Aseprite’ta `walk` ve `attack` etiketleriyle doğru kare aralıklarına geçer, süreleri kontrol eder ve saldırının tek bir karesini elle düzeltir.
   - Godot 4’te panel, köşe sınırları ayarlanmış `Theme` ile gelir. Aynı panel PNG’sini kullanarak başlığı “Eşyalar”dan “Görev eşyaları”na değiştirir ve paneli genişletir. Başlık çerçeveye sığar, köşeler uygulamadaki önizlemeyle eşleşir.
   - Uygulama oyun motorunun okuyabileceği bir asset manifesti yazar.
   - Büyü düğmesinin yalnız beklemede görselini değiştirir ve aynı durum için yeniden teslim eder. Yeni PNG aynı `res://` yoluna yazılır. Godot 4’te kayıtlı sahneyi yeniden açar. Düğmeyi yeniden bağlamadan yeni beklemede görselini görür. Hazır ve kullanılamaz durumları önceki PNG’leri kullanır.
   - Ayşe'nin Codex ajanı CLI üzerinden GameArtCraft'ı kullanır.
10. **Çevrimdışı.**
    - MVP’deki çevrimdışı davranış korunur. İnternet kesilir. Ayşe mevcut projeyi açar, galeride gezinir ve kayıtlı bir PNG'yi dışa aktarır.
    - Grid düzeltme, ölçekleme, palet, dilimleme ve kalite kontrolü çalışmaya devam eder.

## Ek kabul ölçütleri

| Konu | Ölçüt |
| --- | --- |
| Koşullu AI özellikleri | Native kalite, ara görsel ve maske seçicileri mevcut App-server yolunda kullanılamaz. Yalnız ileride desteklenen native dala ait olumlu test koşulludur; kapalı davranış, yerel kalite iyileştirmesi, gerçek iş olayları, açıkça istenen ayrı taslak/refine ve seçim dışı RGBA’yı koruyan yerel maske zorunlu kabul ölçütleridir. Native seed ve kesin üretim ölçüsü vaat edilmez. |
| 2D çıktı doğruluğu | 64×64 sekiz yönlü yürüyüş ve özel hareket Godot 4’te oynatılır; tek kare/direction güncellemesi diğerlerini değiştirmez. Katman ve temas eden sprite ayırmada belirsiz sınırlar düzenlenebilir, görünür RGBA yeniden birleşir. ASCII+Türkçe glif, terrain seam, 9-slice, VFX alfa ve kesin yerel HD ölçüsü ayrı doğrulanır. Belirsiz semantik sonuç kullanıcı tarafından onaylanır veya reddedilir. |
| WebP ve video | Bir animasyon WebP ve video olarak dışa aktarılır, döngüsü korunur. |
| MCP, REST ve SDK | Senaryodaki CLI erişimine ek olarak bir MCP istemcisi, REST istemcisi ve SDK ile aynı ürün komutlarından üretim ve dışa aktarım tamamlanır. CLI dahil bütün erişim yolları aynı Rust ürün davranışını kullanır. |
| Eşzamanlı erişim | Masaüstü aynı projede bir üretim işi yürütürken CLI veya dış erişim istemcisi aynı işi yeniden başlatamaz ve aynı projeye kontrolsüz ikinci yazma sahibi olamaz. İstek mevcut yetkili yürütme yoluna iletilir veya veri/AI isteği oluşturmadan açıklanabilir bir yazma engeliyle durur. Tamamlanan adaylar ve onaylı revizyonlar korunur. |
