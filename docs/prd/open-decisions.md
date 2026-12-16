# Açık kararlar

Burada bekleyen ürün kararları ve deneyle doğrulanacak konular yer alır. Kesinleşen seçimler [ürün kararlarında](decisions.md), uygulama ayrıntıları [teknoloji yığınında](../tech-stack.md) tutulur.

## Teknik

- **Uygulama güncellemeleri:** electron-updater altyapısı başlangıçta kurulur; yayın kaynağı, kontrol zamanı ve kullanıcı tercihleri yayın diliminde seçilir. Yerel çalışma güncelleme ağına bağımlı olmaz.

- **Codex entegrasyonu:** Teknik tercih stdio App-server; yetenek matrisi [Sağlayıcı sözleşmesi](../references/ai-access-validation.md#sağlayıcı-sözleşmesi). Yerel MVP geliştirmesi için ürün sahibi kararı 05.12.2026’da verildi ([Kullanım izni](../references/ai-access-validation.md#kullanım-izni)); OpenAI kullanım koşulları uygunluğu, dağıtım ve gerçek paket kabulü açık. 03.01 uygulanırken güncel uygun kararlı binary/sözleşme seçilir; tarihsel minimum sürüm sabitlenmez.
- **Yazma sahipliği:** MVP’de tek yazma sahibini güvenli biçimde edinme, bırakma ve çökme sonrasında geri kazanma mekanizması gerçek süreçlerle sınanacak. MVP 2’de masaüstü, CLI ve diğer dış erişim yolları için aynı garantinin nasıl korunacağı (mevcut yürütücüye yönlendirme veya ikinci yazanı engelleme) EXP-007 geliştirilmeden seçilecek. İkinci yazanın engellenmesi ve sonucu belirsiz AI isteğinin otomatik tekrarlanmaması zaten kabul koşuludur.
- **MVP 2 dış erişim sınırları (EXP-007):** CLI doğrudan Rust çekirdeğini kullanır; HTTP/OpenAPI host’unun çalışma zamanı ve konumu, SDK paket sınırı ve MCP adaptörünün yerleşimi bu özellik geliştirilirken seçilecek. [Hedef depo ağacında](../../structure.md) bu henüz kararlaştırılmamış deployable/paketler yer almaz. Bu karar CLI, REST, SDK veya MCP kapsamını kaldırmaz.
- **İstenmeyen öğeler:** İstenmeyen öğelerin prompta nasıl dönüştürüleceği (GEN-024).
- **Animasyon kareleri:** Öncelikli yöntem sheet-first, yalnız bozuk kare/yön için ayrı referanslı istek ve isteğe bağlı yerel piksel kilidi. Ürün kabulünde ölçek, yön, hareket ve kimlik doğrulanacak; her serbest hareket otomatik garanti değil.
- **Arka plan kaldırma (EDIT-005) — güncellenecek (14.03 sınırlı yerel karar):** Native alfa korunur; tek nesne için border-connected chroma-key ve konservatif alfa temizliği yerel fixture deneyinde doğrulandı. Degrade, ayrık öğe ve VFX belirsizliğinde otomatik silme yok. Yeni AI isteği gerekmeyen bu profil 14.01 için temel; [14.03 eşleşen gerçek App-server karşılaştırması](../specs/1-mvp/14-background-transparency/tickets/03-decide-the-background-removal-method.md) üç tek denemede tamamlandı: native alfa var ancak AI şövalyenin ince kılıç ucunu, iksirin ayrık parıltısını kaybetti ve üçü de SingleObject incelemesi gerektirdi. Yerel yöntem tercihi güçlendi; opak soft-edge otomatik ayırma ve genel yöntem üstünlüğü açık.
- **Hedef ölçüde aday önizlemesi (EDIT-008, GEN-026) — güncellenecek (12.03 kararı):** [Altı gerçek Candidate deneyinde](../specs/1-mvp/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md) iki eksende enerji oranı ≥0.65, normalize güven ≥0.50, en az üç ayrı sınır ve blok tutarlılığı ile ölçüt belirlendi; aksi halde belirsiz, yerel alan önizlemesi ve manuel ayar. Exact ölçü onay değildir. Guide kullanılan/kullanılmayan kanıt karşılaştırıldı; Grid aracında açıkça onaylanan logical-grid guide kimliği yerel tarife kaydedilir ve güveni geçen ölçüm öne alınır. Gerçek sağlayıcıyla bütünleşik kabul açık. 12.01/12.02 mevcut Rust güven kararını kullanır.
- **Saydamlık eşiği (EDIT-026) — güncellenecek (14.03 sınırlı yerel karar):** Native özgün RGBA veya chroma-key sonrası, cutoff öncesi ayrı korunmuş PNG her eşik için yeniden okunur. Yerel 32/64 fixture deneyinde native iki piksellik kılıç ucu geri geldi, opak kompozitte kayıp gerçek alfa ve karışık RGB geri üretilemedi. VFX/HD PreserveGradients profiline binary cutoff uygulanmaz. 14.02 için yerel arayüz hazır; gerçek üç App-server örneğinde Source/pre kademeli alfa korundu, SingleObject reddedildi ve gerçek şövalye ucu AI Source’ta kayıp olduğundan geri gelmedi. Eşleşen eşik kabulü ve Candidate/Revision yaşam döngüsü açık.
- **Karakter ve poz referansı (GEN-002, CTX-003):** İki ayrı girdi App-server’da doğrulandı; tek örnekte kimlik ve poz birlikte gözlendi. Genel doğruluk ve paketlenmiş ürün kabulü açık; tek referans yedeği korunur.
- **Animasyonun motorda oynatılması (EXP-005):** Spike Godot 4.7.2-stable ile gerçek import/playback doğruladı; ürünün güncel hedef uyumluluk matrisi [25.01](../specs/2-mvp-2/25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) uygulanırken seçilecek; `Parallax2D` için en az 4.3 gerekir. Ürün kabulünde spike’ta gözlenen sekiz yön playback yeniden sınanacak; sekiz yönlü yürüyüşte tek `SpriteFrames` içindeki yön adları ve yalnız bir yön güncellendiğinde diğerlerinin değişmediği denenecek. `SpriteFrames` ve kırpılmış kareler için `AtlasTexture` kenar payı gerçek bir içe aktarma ile denenecek. Gizlenen kare, göreli kare süresi ve ayak hizası için sonuç editör önizlemesiyle karşılaştırılacak.
- **Geçiş atlası bağımlılıkları (EDIT-020):** Yerel prototipte aynı yoldaki PNG değişimi ve proje yeniden açılışı sonrasında yalnız bağlı atlasların eski olarak gösterildiği doğrulanacak. Yeniden hazırlanan platformer geçişinin görsel uyumu ayrıca incelenecek. PixelLab’ın ortak taban örneği üstten görünümlü arazi içindir. [PixelLab MCP kılavuzu](https://api.pixellab.ai/mcp/docs)
- **Gerçek boyut önizlemesi:** 1:1 çizimin Retina ve farklı ölçekli ekranlarda kaynak piksellerini doğru göstermesi, pencere ekranlar arasında taşındığında ve PNG yeniden açıldığında denenmeli.
- **Düzensiz sheet:** Yerel kesim ve düzeltme akışında kopuk parıltının konumu, bitişik eşyaların ayrılması ve saydam kenarların korunması örnek PNG’lerde sınanacak.
- **Godot arazi kuralları (GEN-010, EDIT-021, EXP-005):** Teslim edilen `TileSet` arazi kurallarının gerçek bir Godot 4 içe aktarmasında doğru okunduğu, arazi fırçasıyla platformer geçişlerinin yerleştiği ve atlas yeniden hazırlandığında boyanmış haritanın bozulmadığı denenecek.
- **Godot UI teması (GEN-007, EDIT-012):** `Theme` içindeki 9-slice kenar paylarının uygulama önizlemesiyle eşleştiği ve hazır/kullanılamaz durumlarının düğmenin normal ve devre dışı görünümüne doğru bağlandığı denenecek.
- **UI durum teslimi:** Tek durum için verilen onayın diğer durumları tamamlanmış göstermediği ve manifest yollarının onaylanan dosyaları açtığı doğrulanacak.
- **Klipler arası hizalama:** Eğilme ve sıçrama gibi kasıtlı poz farkları korunurken gövde ölçeğinin düzeltilebildiği, piksel ayrıntısı ve ayak hizasının Godot 4’e taşındığı denenmeli.
- **İlk örnek onayı (JOB-011, JOB-012):** İş kayıtlarından, örnek reddedilip yeniden denenirken diğer dokuz eşya için Codex’e istek gönderilmediği ve onayın ardından yalnız kalan dokuz işin başlatıldığı doğrulanacak.
- **Reçete formu (JOB-004, JOB-005):** Çalışan saldırı reçetesi ikinci karakterle kısa formdan yürütülecek. İş kaydındaki girdiler ve Codex’e sağlanan bağlam formdaki seçimle karşılaştırılacak. Yeni teslimin ayrı dosyaya yazıldığı, kaydedilmiş reçetenin ve önceki teslimin korunduğu kontrol edilecek.
- **Asistanın form doldurması (JOB-019, JOB-004):** Sohbet isteğinden doğru reçetenin ve alanların seçildiği, Ayşe "Başlat"a basmadan Codex’e üretim isteği gönderilmediği iş kayıtlarından doğrulanacak. Uygun reçete olmayan istekte üretim ekranının tarif, referans ve kurallarla doğru doldurulduğu denenecek.
- **Reçeteye devam:** Referans, palet veya ara dosya değiştiğinde etkilenen adımların belirlenmesi, silinmiş bir ara çıktının saptanması ve geçerli karelerden paketleme sırasında yeni AI işi açılmaması denenmeli.
- **Renk varyantı:** Tıpa ile sıvının aynı tonu paylaştığı bir iksirde önizleme ile PNG karşılaştırılacak. Saydamlık ve eşlenmemiş renkler değişmemeli.
- **Maske ve yön üretimi:** Native maske mevcut App-server yolunda desteklenmiyor. Referanslı miğfer adayı önce kaynakla hizalanacak; 32×32 ve 64×64 örneklerinde seçim dışı RGBA ve kaynak alfa birebir korunacak, kötü hizalanmış aday reddedilecek. Kuzeybatı yürüyüşü yenilenirken kamera ve kılıcın tutulduğu el ayrıca incelenecek.
- **Hareketli pelerin:** Her karede omuz hizası ve öne geçen kolun doğru görünmesi, gövdeyi yeniden üretmeden ayrı pelerin sheet’iyle sınanacak.
- **BMFont teslimi (GEN-011):** Harf başına genişlik ve aralığın Godot 4’te uygulama önizlemesiyle aynı satır uzunluğunu verdiği denenecek.
- **Font teslimi:** Eksik Türkçe glifleri mevcut çizgi kalınlığında tamamlama ve Godot 4’te harf kodu, aralık ve atlas hücresi eşlemesi doğrulanacak.
- **Sabitlenmiş girdiler:** Kaynak aynı yolda değiştirildikten ve proje yeniden açıldıktan sonra eski görsel ve kuralların yeni işte kullanılabildiği denenecek.
- **Döngü uyarısı:** Yerel karşılaştırmada görünür sıçrama ile kasıtlı bekleme içeren klipler denenerek yanlış uyarılar değerlendirilecek.
- **Aseprite dosyası:** Gerçek Aseprite’ta iki etiketin aralıkları, kare süreleri ve tek kare düzenlemesinin kaydedilebildiği doğrulanacak.
- **Paylaşılan sürüm (LIB-003, LIB-006):** İki proje kapatılıp yeniden açıldığında her birinin seçtiği iksir sürümüne eriştiği ve birindeki güncellemenin diğerinin seçimini değiştirmediği doğrulanacak.
- **Godot klasörüne teslim (EXP-005, LIB-007):** Godot editörü açıkken aynı yola yazılan PNG’nin yeniden içe aktarıldığı, `.import` ayarlarının ve sahne bağlantılarının korunduğu denenecek. Aday ve geçici dosya klasörlerinin içe aktarmaya girmemesi (örneğin `.gdignore`) ve proje klasörü Godot kökünün dışındayken davranış belirlenecek.
- **Yeniden teslim (EXP-005, EXP-006):** Godot 4’te tek bir UI durumu yeniden teslim edilecek. Manifestte aynı duruma tek güncel kayıt düşmesi ve mevcut sahnedeki üç bağlantının yeniden içe aktarma sonrasında doğru PNG’leri göstermesi sınanacak.
- **Klasörden iş eşleştirme (LIB-014, CTX-009):** Benzer adlara sahip farklı kliplerde işin yalnız kullanıcının oynatıp onayladığı dosyayla tamamlandığı, eşleşmeyen saldırı işinin açık kaldığı denenecek.
- **Arşivden alınan sürüm (LIB-014):** Aynı adlı iki klipten seçilenin projeye alındığı, diğerinin kaynak yoluyla ayırt edildiği ve harici disk çıkarılıp proje yeniden açıldığında seçilen klibin oynadığı macOS’ta doğrulanacak.
- **Codex iş girdileri:** İş öncesinde gösterilen dosya sürümleri ve metinler, seçilen programatik yola sağlanan gerçek girdiler ve üretim kaydıyla karşılaştırılacak. Çıkarılan stil kuralının ve bağlanmayan hikâye notunun Codex’e proje bağlamı olarak verilmediği sınanacak.
- **Yazısız panel (GEN-007, EDIT-012, EXP-005):** Seçilen Codex yoluyla üretilen panelde yazı veya harf kalıntısı olup olmadığı incelenecek. Godot 4’te aynı PNG ve dilim sınırlarıyla iki başlık ve iki genişlik denenerek köşeler önizlemeyle karşılaştırılacak.
- **Yarı saydam VFX (GEN-008, EDIT-026):** Efekt rengi chroma arka planına yakın bir klipte yerel temizleme denenecek. Dışa aktarılan sheet kar ve mağara üzerinde oynatılırken halkanın kendi rengini ve kademeli saydamlığını koruduğu, kenarda arka plan renginin kalmadığı kontrol edilecek.
- **Godot parallax sahnesi (EDIT-015, EXP-005):** Teslim edilen `Parallax2D` sahnesinde kaydırma oranlarının uygulama önizlemesiyle aynı kamera hareketinde aynı görüntüyü verdiği ve katman değişiminden sonra sahnenin korunduğu denenecek.
- **Parallax katmanı (EDIT-006, EDIT-015):** Yerel katman değişiminde aynı kamera hareketi tekrarlanacak ve diğer iki PNG’nin içeriği karşılaştırılacak. Ağacın arkasında kalan dağ dokusunun komşu piksellerle uyumlu biçimde tamamlanabilmesi ayrıca seçilen Codex yoluyla denenmeli.
- **Yerel işleme gerektiren özellikler:** [2D teknik sonuçları](../references/ai-access-validation.md#kalıcı-teknik-sonuçlar) teknik adaylar: seam/köşe geçişleri, AI bitmap glyph + kerning, marker-guided katman/sheet, local mask, yerel seed. Rust ürün uygulaması, farklı örneklerde semantik kalite ve PSD katman koruması henüz doğrulanmadı.

## Kapsam

- **MVP 2'nin beşinci ve sonraki dilimleri:** İlk dört dilim karara bağlandı. UI ve VFX diliminden sonra proje hafızası, otomasyon ve diğer grupların sırası.
- **Diğer oyun motorları:** Godot 4'ten sonra desteklenecek motorlar (EXP-005).
- **Başarı ölçütlerinin hedef değerleri:** [MVP’de tanımlanan](1-mvp.md#başarı-ölçütleri) ilk PNG süresi, harici araçsız kabul, AI isteği sayısı, yerel düzeltme süresi ve kabul oranlarının hedef değerleri ilk denemelerden sonra belirlenecek.

## Kullanıcı deneyimi

- Ekranlar, akışlar ve etkileşimler: masaüstü navigasyonu, proje seçimi/değiştirme, editör ve aday karşılaştırması, ayrı panel veya ekran seçimi, klavye davranışları. Renderer’ın route/view bileşimi bu kararla belirlenir; domain modülleri ayrı ekran taahhüdü değildir.

## İş modeli

- **Lisans:** Açık kaynak mı, kapalı kaynak ama ücretsiz mi.

## Risk

- **AI erişimi:** App-server teknik olarak doğrulandı; dağıtılacak ürünün abonelik temelli kullanım izni belirsiz. [Teknik deneyler](../references/ai-access-validation.md) No-Go.
- **B planı:** Kullanıcı ayrı ücretli API/API anahtarı istemiyor. Uygun Pro/Business aboneliklerine dahil [API kredileri](https://developers.openai.com/api/docs/guides/chatgpt-api-credits) araştırıldı; hesap uygunluğu/bakiye doğrulanmadı ve yol seçilmedi. Ürün kararı değişmedikçe anahtar, kredi aktivasyonu veya ayrı API çağrısı yoktur.
