# GameArtCraft MVP 1 · Tasarım ve kullanım araştırması

19 Aralık 2026 · Masaüstü · f353a1b1 · Tasarım önerisi, ürün kararı veya uygulanmış değişiklik değildir.

[16 ekran · Önce ve sonra](once-sonra.html) · [PDF sürümü](once-sonra.pdf)

[Görsel tasarım ve kasvet incelemesi](atmosfer.md) · [Etkileşimli karşılaştırma](karsilastirma.html) · [Yeni skill kaydı](atmosfer-skiller.md)

**[İkinci inceleme ve güncellenen öncelikler](devam.md)** · Yeni deneyler iki taslaktan birinin kaybolabildiğini, bazı 1× önizlemelerin yanlış ölçekte olduğunu ve bir hata mesajının düğmelerin altında kaldığını gösterdi. Önce bu riskleri ele alın. Aşağıdaki ilk değerlendirme karşılaştırma için korunuyor.

**Önerim, koyu atölyeyi ve mevcut malzeme dilini korumak.** İlk düzeltmeyi onay anında yapardım. Kullanıcı tek bakışta hangi görselin, hangi ölçüde, hangi kayda dönüşeceğini görmeli. İkinci hamle, bu kararı dar pencerede de verebileceği kadar tuval ve okunur yazı sağlamak. Karakter için en büyük fırsat, açılıştan ilk boş projeye geçişte ve kullanıcının kendi sanatının sonuçlara, raflara ve teslim kaydına nasıl taşındığında.

[Kanıt defteri ve yöntem](kanit.md) · [40 skill'in ayrı katkıları](skill-kaydi.md) · [Karşılıklı model eleştirileri](modeller.md) · [Mesleki araçlar ve kaynaklar](referanslar.md) · [İlk Astra](astra.md) · [İlk Opus](opus.md) · [Opus yanıtı](opus-yanit.md)

## 1. Kullanıcının kaybettiği şey

[Ürün vizyonu](../../../prd/vision.md) ve [Ayşe'nin senaryosu](../../../prd/mvp-01-single-image-production.md) için başarı, örneğin şövalyenin ince kılıç ucunu 32 × 32'de koruyup doğru sürümü oyuna taşıyabilmek. Üretim sadece bir aşama. Yerel PNG ile başlayabilen, daha sonra bir varyant üretebilen ve bağlantı kesilince çalışmaya devam edebilen bir araçtan söz ediyoruz. Arayüzün asıl değeri her adımda görsel ile kayıt arasındaki bağı korumak.

**Kanıt dili.** “Gözlem” çalışan uygulama veya Paper'da görüleni, “ölçüm” sayılan veya hesaplanan değeri, “yorum” kullanıcı açısından olası sonucu, “öneri” sınanacak değişikliği ifade ediyor. Kullanıcı görüşmesi yapılmadı. Yorgunluğun nedeni, hata oranı ve hız kazanımı hakkındaki yorumlar hipotez.

| [İlk açılış](kanit/baslangic.png) | [Proje oluşturuldu](kanit/bos.png) |
|---|---|
| ![Şelaleli çalışma adası ve iki proje eylemi](kanit/baslangic.png) | ![Henüz görsel yokken tüm koleksiyon kontrolleri](kanit/bos.png) |

**Gözlem ve ölçüm.** Aynı tema içinde koyu nötr piksel payı açılışta %65,0, boş Library'de %97,8, Generate örneğinde %96,9, dolu palet ekranında %67,6. [Ölçüm yöntemi](kanit.md#ton-ve-kontrast) görseli de sayıyor. Bu değişim, tasarımın canlılığının büyük kısmını içeriğe bıraktığını gösteriyor. Paper'daki [08.1 dolu raflar](https://app.paper.design/file/01M8Y5VE3YSGDE3N74K13SJ61S/p-1-0) çok sayıda farklı siluetle çalışıyor. Kullanıcının ilk yarım saatinde bu içerik henüz yok. Tek bir koyu sprite ile çalışan deneyimli kişi için de benzer boşluk oluşabiliyor.

**Yorum.** Kasvet, dört şeyin aynı anda gerçekleşmesiyle artıyor.

1. Yüzeyler birbirine yakın. Zemin ve quiet yüzeyin kontrastı 1,09:1. Üst, yan ve iç bölümler ayrımı anlatmak için çok sayıda kenar, bölme ve küçük başlığa yaslanıyor. Gözün takip edeceği ana eksen zayıflıyor.
2. Karar bilgisi küçük yazıya iniyor. 1440 × 900'de Grid örneğinde 74 metin öğesinin 50'si 12 px veya altında. Bunların içinde 10 px kayıt ölçüsü ve 11 px durum var. Aynı temadaki bağlantı teşhisinde 53 öğenin yalnız 11'i bu aralıkta. Metnin görevini değiştirmek için tema değişmesi gerekmiyor.
3. Ağırlık ters dağılıyor. Boş projede kullanılacak nesne olmadan görünüm ve ölçek kontrolleri, iş detayında üç büyük teknik durum kutusu, teslimde her şey yolundayken açık kontrol tablosu var. Hangi sonucun eyleme konu olduğu birkaç bölgeye dağılıyor.
4. Başlangıçtaki özenli illüstrasyonla üretim alanı arasında görsel kopuş var. [Import](kanit/01-external-png.png) ve [kilitli proje](kanit/01-second-writer.png) hâlihazırda karakterli. Her yere illüstrasyon eklemek, hazırlanmış işin önüne geçer. En güçlü geçiş, ilk gerçek görsel geldikçe markanın ona yer vermesi.

## 2. En kritik üç an

### A · Ekranda 64, onayda 32

![Ana sahne ile onay hedefi farklı ölçülerde](kanit/onay.png)

**Gözlem.** [Yolculuk](../../../../.claude/skills/verify-gameartcraft/journeys/approval.verify.ts#L100) Grid sonucunu 32 × 32 kaydediyor. Sonra kullanıcı 64'ü seçiyor ve henüz uygulamadan Approve'a gidiyor. Üstte kayıtlı sonucun ID'si, sahnede 64 × 64 önizleme, sağda 32 × 32 Prepared result, altta yine 64 × 64 True size var. Kayıtlı sonuç doğru. Kullanıcı iki ayrı “sonuç” okuyor. [EditorFrame](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor-frame.tsx#L190) kayıtlı Candidate üzerinden, [Grid](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/grid-tool.tsx#L322) önizleme üzerinden konuşuyor.

**Öneri.** Sadece uyuşmazlık hâlinde eyleme bitişik iki satır göster. Örnek İngilizce metinler üründeki dili izliyor.

> **Preview · 64 × 64 · Not applied**  
> Saved candidate C-3DAB · 32 × 32  
> **Apply grid**　 Review saved 32 × 32

Apply yeni sonucu oluşturur. Onay ayrı kalır. Kayıtlı adayı seçen kişi o sonucu büyüterek inceler. İptal aynı taslağa, yakınlaştırmaya ve odağa döner. Gerçek onayda “Approve C-3DAB · 32 × 32” veya aynı bilgiyi eyleme bağlı sabit satırda göster. Kullanıcı Before'a bakıyorsa sırf Before seçili diye engelleme. Güncel olmayan önizleme, devam eden hesap veya geçersiz kaynak için mevcut güvenlik koşullarını gevşetme.

**Kayıt güveni.** [Teyit alınamadı](kanit/17-unconfirmed.png) durumunda üst bölüm onayın doğrulanamadığını, alt bölüm Library'de hiçbir şey değişmediğini söylüyor. İkincisini yalnız sonuç biliniyorsa söyle. Kesin hata, belirsiz sonuç, yazma engeli ve eski önizleme farklı eylemler ister. Belirsiz durumda mevcut kaydı kontrol etme yolu ver. Yeni bir kayıt denemesinin güvenliğini yalnız arayüz varsaymasın. [Onay durumları ve kod](kanit.md#onay-durumları).

### B · Pencere testi geçiyor, tuval kapanıyor

| Bugün, Grid | Aynı içerik, ayrı satır denemesi |
|---|---|
| ![Üç sıra araç sahnenin altını kapatıyor](kanit/current.png) | ![Araçlar panelin altına da yayılıyor](kanit/dock-row.png) |

**Ölçüm.** 760 × 550'de 104 px, 1001 × 760'ta 48 px düşey örtüşme var. 1440 × 900'de yok. Hem [üretim derlemesi](kanit/editor-grid.png) hem [deney varyantı](kanit/current.png) bunu gösteriyor. 760'ta etiketli ayrı satır inspector yüksekliğinden 72 px alıyor. Sadece ikon kullanan [compact](kanit/compact.png) sağ alanı koruyor fakat aracı tanıma maliyeti yaratıyor. [Yatay kaydırma](kanit/scroller.png) dört aracı ilk bakışta saklıyor.

**Öneri.** Pencere genişliğinden önce gerçek araç grubunun gereken genişliğini ve kullanılabilir tuval yüksekliğini dikkate al. Genişte mevcut konum. Sığmadığında normal akışta etiketli satır. Bu seçim işlem parametrelerini sabit eylemin arkasına itiyorsa kompakt araçlara geçip etkin aracın adını ve değerini görünür tut. Odağa ve hover'a aynı açıklamayı ver. 1001 px örneği nedeniyle sabit 1000 eşiğini kopyalama. Hiçbir düzen, pikseli göstermek için kendiliğinden Fit seçmesin.

### C · Aynı kayıt iki fiille anlatılıyor

[Palette remap görüntüsünde](kanit/02-palette-before.png) üstte Save remap Candidate ve sağda Apply remap aynı [handleSaveRemap](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/palette-tool.tsx#L862) işlevine bağlı. Reset ve Discard draft da aynı audit görünümüne dönüyor. Çağrılma koşulları birebir aynı değil. Kullanıcı iki adım varmış gibi düşünebilir. Tek kayıt adı ve tek birincil konum seç. İkinci erişim gerekiyorsa aynı fiil ve aynı uygunluk koşulu kullan.

[HD örneğinde](kanit/hd.png) Prepare HD delivery ile Approve gerçekten iki farklı işlemdir. Hedef ve ayarlar kayıtla eşleştiğinde Approve, ayrıştığında Prepare öne çıksın. Ölçü aynı kalıp Cover değişebileceği için yalnız genişlik ve yükseklik eşitliğine güvenme. [Onay yaşam döngüsü](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) uyarınca yeni Candidate, aynı Asset için yeni Revision, bağımsız Asset ve diske PNG yazma ayrımları korunmalı.

## 3. Yolculuk boyunca tasarım incelemesi

| Yüzey ve kanıt | İyi çalışan bölüm | Sürtünme ve önerilen davranış |
|---|---|---|
| 00 · [Proje kabuğu](../../pages/mvp-01-single-image-production/00-shared-shell.md) | Dört çalışma yüzeyi ve üstte arka plan işi. Proje, worker ve AI birbirinden ayrılabiliyor. | Kısalmış proje yolu, aktif sekme, iş ve seçili aday farklı yerlere yayılıyor. Proje adını ve gelinen yolu koru. Dosya yolu doğrulama veya aynı adlı proje ayrımında tam erişilebilir olsun. Sürüm bilgisi en düşük önemde. |
| 01 · [Başlangıç ve sahiplik](kanit/01-second-writer.png) | Sahne, klasör modeli, Retry ve başka klasör yolu anlaşılır. | İkinci yazıcı engeli gerçek bir durma nedeni. Bu uyarı yerel işi etkilemeyen Codex Offline'dan daha baskın kalmalı. Boş Library'de geniş üst araç setini ilk içerik gelene kadar sadeleştir. |
| 01 · [Import ve Inspect](kanit/01-external-png.png) | Dosya ve gerçek ölçü gösteriliyor. Fotoğraf nesneleri ürüne özel. | 2 × 2 örnekte sahne dekoru dosyadan daha tanınır. İlk kullanımda koru, tekrar ve dar alanda ölçü, orijinal ve hedefe yer aç. Inspect'in yalnız dosyaya baktığını, Import'un projeye kopyaladığını eylem yanında belirt. |
| 02 · [AI Connection](kanit/02-missing-executable.png) | Seçilebilir executable, kopyalanabilir komut ve yerel çalışmanın sürmesi açık. | Bilinmeyen kota boş sayaçla %0 gibi okunabilir. Veri gelene kadar yalnız “Usage unavailable” ve nedenini göster. Ayrıntı isteyen için sürüm, oturum ve tanı kaydı korunur. |
| 03 · [Art Direction](kanit/palet.png) | Geniş swatch, numara ve hex. Ürünün canlılık için en iyi iç örneği. | Kayıtlı palet, bu üretimde seçilen palet ve kilit aynı şey değil. Profil değişince devralınan tür ve kilidi ayarın yanında özetle. Özel renkleri seçili göstermek için swatch'ın dışına nötr işaret koy. |
| 04 · [Generate](kanit/uret.png) | Solda ayarlar, sağda hedef sahnesi. “What's sent” ayrıntıyı ayırıyor. | “32 × 32” büyük kesik karede gerçek fiziksel ölçü sanılabilir. “Target · 32 × 32 px” etiketi ve gerekirse ayrı 1:1 örnek kullan. “4 candidates · 4 requests” tek düşünce olsun. [Paper 04.1](https://app.paper.design/file/01M8Y5TZVQKM8YWNMKX2R8HFG5/p-1-0) sonuçlu hâli gösteriyor, boş sahneyi onunla eşdeğer değerlendirme. |
| 04/19 · [AI edit](kanit/03-edit-composer.png) | Önceki Revision ve henüz gönderilmemiş sonuç yan yana. | “Not sent” doğru ama ikinci görüntü yokken hata gibi okunabilen “Candidate preview unavailable” gereksiz. “New candidate will appear here” yeterli. Kullanıcının hangi Revision'ı gönderdiğini kısa ad, R ve görselle sabitle. |
| 05 · [Arka plan işi](kanit/02-background-progress.png) ve [S4](kanit/is.png) | Başka sekmede çalışırken ilerleme korunuyor. Retry kapsamı ve yeni istek sayısı biliniyor. | İş özetinde hazırları öne al. Kullanıcı özellikle S4'ü seçtiyse Retry kalabilir. [Paper 05.2](https://app.paper.design/file/01M8Y5V35GSYN0E6VNV1BXF9Y8/p-1-0) gibi iki yolu aynı bölgede tut. Belirsiz iş, kesin hata ve iptal aynı rozete indirgenmemeli. |
| 05/12 · [Compare geniş](kanit/karsilastir.png) ve [dar](kanit/review-compare.png) | Kaynaklar farklı boyutta olsa bile hazırlanan görüntüler ortak ölçekte. Grid belirsizliği aday düzeyinde. | Dar yükseklikte ilk görünümde Source var, Prepared aşağıda. Önce hedef ve 1:1, sonra kaynak. Alt şeridi genişte yalnız kartlarla aynı işi yapıyorsa azalt. Dar 1–2 / 3–4 geçişinde ve hata slotunda erişimi koru. |
| 06 · [Grid ve ölçek](kanit/editor-grid.png) | Pitch, phase, palet ve hedefi ayırabiliyor. | Otomatik tespit güvenilirken elle düzeltmeyi ikinci sıraya al. Belirsizken aç ve değişen X/Y etkisini sahnede göster. “Target 32 × 32” ile “Zoom 4×” aynı yerde tek çarpan gibi okunmasın. |
| 06 · [Alpha](kanit/04-lowering.png), [silgi](kanit/03-undo-restored.png) ve Cutout | Eşiği düşürünce ince uç geri geliyor. Yerel geri alma orijinali koruyor. | Değişen pikselleri isteğe bağlı geçici maske ile incelet. Sonucu kontrol ederken maskeyi kapat. Silgi, örnekleme ve pan farklı imleç kullansın. Undo kapsamı bu taslakta kalmalı. |
| 06 · [Renk varyantı](kanit/02-four-matches.png) | Aynı rengin istenmeyen tıpa pikseline de uygulandığı anlaşılabiliyor. | Sayı tek başına konumu söylemiyor. “4 matching pixels” yanında geçici gösterim, Every match ve Painted area seçimini işlemden önce görünür tut. Yeni mavi iksirin ayrı Asset olacağını belirt. |
| 07 · [Onay](https://app.paper.design/file/01M8Y5VACTD7AVHCTCXFZ9BQJK/p-1-0) | Hazırlanan sonuç ve yeni R bilgisi var. | Anlamlı dosya kökünden değiştirilebilir ad öner. “Untitled”, kimlik veya uzun prompt'u otomatik isim yapma. Aynı adlı öğelerde varlık kimliğini saklama. Yeni Asset, yeni Revision ve ayrı varyant için etkiyi fiilde ayır. |
| 08 · [Library](kanit/ara.png) ve [Record](kanit/06-generation-record.png) | Raf ve liste iki arama biçimini destekliyor. Teknik kaydın geriye dönük bulunması güçlü. | “Blue Shield Knight” rafta kısalıyor. Seçili ad ve R'yi görünür tut. ID, soy zinciri ve prompt ayrıntısı erişilebilir kalsın. Etiket düzenleyince aynı rafa ve kaydırma konumuna dön. |
| 09 · [PNG doğrulama](kanit/ihrac.png) ve [1100 px makbuz](kanit/makbuz.png) | Diski geri okuyor. Yazıldı ve doğrulandı ayrı aşamalar. | Başarıda ad, R, gerçek ölçü, alfa, konum ve istisnalar ilk sırada. Teknik tablo açılabilir. Eşleşmezlikte ilgili satır ve lens kendiliğinden açık. 760 ve 1100'de badge 160 px içerik için 154 px ayırıyor. Gerçek metin kaybını ayrıca teyit et. |
| 10/21 · [Offline](kanit/cevrimdisi.png), [hasarlı proje](kanit/library-damaged.png) | Taslak korunuyor, hasarlı kayıt sağlam varlığı kilitlemiyor. | Alt satırdaki sarı durum ile Generate içindeki pembe işaretin anlamını ayır. Bağlantı yoksa kalıcı tek özet, AI talebi engellenince yakın neden ve çözüm. Yerel yazılamıyorsa ilgili kaydetmede kalıcı uyarı. Kayıt belirsizliği toast ile kaybolmasın. |

### Aynı görünen iki arama aslında farklı davranıyor

Üst [Search assets](../../../../apps/desktop/src/renderer/features/projects/ui/project-creation.tsx#L293) yazarken [searchAll](../../../../apps/desktop/src/renderer/features/library/ui/library-state.ts#L52) çağırıyor. Seçimi ve etiketi temizleyip kapsamı all yapıyor. İç [Filter library](../../../../apps/desktop/src/renderer/features/library/ui/library-browser.tsx#L1206) yalnız aranan metni güncelliyor. İki kutu aynı metni gösterirken “Characters” filtresi birinde kalıyor, diğerinde kayboluyor. Birini körlemesine kaldırmak işlev kaybettirir.

Library içindeyken tek görünür arama, yanında mevcut kapsam ve açık “Search all assets” yolu öneriyorum. Diğer yüzeylerde global arama girişini koru. Mod+K o anki bağlama uygun alanı odaklasın. Esc odaktan çıkma ile filtre temizlemeyi birbirine karıştırmasın. Bir global sorgu taslağı veya düzenlemeyi sessizce terk ettirmemeli.

Dört çalışan prototipte aynı sonuçsuz sorguyu karşılaştırdım. [Mevcut](kanit/arama-current.png) başlıkta alan açıyor. [Steady](kanit/arama-steady.png) sütunu koruyor ama boşluğu iki defa açıklıyor. [Anchored](kanit/arama-anchored.png) aramayı sabit başlangıca alıyor, bir satır harcıyor. [Sticky](kanit/arama-sticky.png) filtreden düşen eski varlığı ve aktif Export'u tutuyor. **İlk tercihim anchored'ın sabit arama konumu ve mevcut tasarımın sonuç yokken eski eylemleri kaldırması.** Düşük yükseklikte ek satır ilk rafı gizliyorsa tek satırda sabit başlangıcı dene.

## 4. Ana tasarım sisteminde ne değişmeli?

[Foundations ve bileşen kararları](../../pages/design-system.md), [Paper haritası](../../README.md) ve [gerçek token'lar](../../../../packages/ui/src/styles/globals.css) birlikte okunmalı. Haritadaki bazı seçimler hâlâ TBD. Koddaki her değeri onaylanmış kalıcı kural, Paper'daki her örneği tamamlanmış ürün saymadım.

| Katman | Korunacak | İyileştirme ve yayılacağı yer |
|---|---|---|
| Kimlik | Nib, tek koyu tema, düz yüzeyler, turuncu, Mitr, Atkinson Hyperlegible Mono, Lucide, 7 px köşeler, piksel kenarı ve basılınca kısalan gölge | Kabartmayı gerçekten basılan nesnelerde tut. Salt bilgi bloklarına düz zemin, gruplar arasına belirgin aralık ver. Kütüphane rafı ve Import'taki fiziksel nesne dili yeterli marka malzemesi. |
| Yüzeyler | Sahne #141414, kabuk #191919, çalışma alanı #232323 | #2A2A2A'yı sessiz grup, #333333'ü geçici veya etkin panel olarak deneyip yan yana aynı tonda üç katmanı azalt. Seçim için yalnız bu farkı kullanma. Önce mevcut rampa. |
| Yazı | Mitr 15/24 gövde, 20/28 bölüm, mono 14 teknik veri | Karar dili için 13–15, ölçü ve R için 14, yardımcı kısayol ve ikincil sayaç için 12 px dene. 9–11 px içine kritik anlam koyma. Adı öne al, kısa ID'yi tam ve kopyalanabilir tut. Önce yinelenen etiket ve güvenceyi çıkar. |
| Etkileşim | Beyaz aktif sekme, mavi nesne seçimi, beyaz dış odak halkası, turuncu ana eylem | Odak ile seçim eşzamanlı görünmeli. Koyu/açık sanatta nötr ara kenar ve dış seçim çizgisi. Seçili renk örneğini içeriden boyama. Düğme rengi ve etkisi yükleme, basılı, disabled ve hatada aynı mantığa uysun. |
| Durum | İş, doğrulanmış dosya ve onay ayrı gerçekler | Olağan durumda “3 candidates ready” gibi eyleme dönük kısa özet. “PNG available · Turn interrupted” gibi ayrışmalarda eksenleri açıkça göster. Durum ikonu, metin ve gerektiğinde renk. Belirsizliği başarıya veya sıfıra indirgeme. |
| Zaman | 120 ms sonlu geçiş, reduced motion, araçta doğrudan yanıt | Görsel ve değerler birlikte değişsin. Önizleme hesabı sürerken eski sonucun durumu anlaşılsın. Piksel üzerinde dekoratif fade, titreşim, sürekli parlayan durum ve gecikmeli araç dizilimi kullanma. |
| Kontrol dili | Ortak Button, Tooltip, Dialog, gerçek dosya seçici | True size içindeki 18 px kareleri 24–28 px hedeflerle sar. Editörde Grass, Export'ta Green background aynı prova işlevini görüyorsa adını ve sırasını birleştir. Her iki yerde klavye odağı, seçili işareti ve erişilebilir ad sağla. |

**Sistemden gelen problemler.** Yakın yüzey basamakları, ürün ekranlarında çok küçük yazıya izin veren uygulama örnekleri, dolu raflara göre kurulmuş görsel denge, aynı önemde tekrarlanan kartlar ve çift arama için kapsam dilinin eksikliği. Bunlar tek ekranın CSS'ini değiştirerek kalıcı çözülmez.

**Uygulama veya akıştan gelen problemler.** Grid ve kayıtlı adayın farklılaşması, Remap'in iki adı, 1001 px dock taşması, teyitsiz kayıttaki kesin cümle, iki aramanın filtre üzerindeki farklı etkisi, seçili S4'te yolların ayrılması ve HD hazırlığı. Bunlar ortak düğmenin rengini değiştirerek çözülemez.

**Küçük kalite ayrıntıları.** “Colour” ve “Color” için tek İngilizce yazım seç. Hex kopyası başında # ile tutarlı olsun. Toplamı değişen iş sayısını sabit genişlikte rakamlarla göster. Tıklanabilirlik için gölgeyi, okuma sırası için boşluğu kullan. Dar alanda dosya adı kısalırken uzantı ve ayırt edici son ek kalsın. Tam metne fare, klavye ve kopya ile erişilebilsin. [Ölçüm, ekran ve odak eşikleri](referanslar.md) bu değişikliklere sınır koyuyor.

## 5. Renk algısı ve farklı sanat türleri

Çevre rengi, fiziksel olarak aynı kalan bir tonu farklı algılatabilir. [Eşzamanlı kontrast araştırması](https://pubmed.ncbi.nlm.nih.gov/9382808/) bu etki için dayanak. Şeffaf sınırda ayrıca alfa karışımı nedeniyle görüntülenen piksel değişir. Bu nedenle renk kararında nötr çevreyi, oyun bağlamı denemesinde renkli zemini ayrı kullanırım. Green/Grass yararlı bir prova, tarafsız renk referansı değil. Dama şeffaflığı bildirir ama tek başına kenar doğruluğunu kanıtlamaz.

| Görsel ve görev | Mevcut kanıt veya açık risk | Önerilen karşılaştırma |
|---|---|---|
| Çok küçük, 1 px ayrıntılı sprite | [Eşik düşünce kılıç ucu geri geliyor](kanit/04-lowering.png). 1:1'de karar vermek hassas. | 1:1 ile tam sayı büyütme yan yana. Grid'i 1:1'de gizle. Gerçek boyutta siluet, büyütmede hangi pikselin değiştiği sorulsun. |
| Koyu kontur, siyah saç, gece objesi | Koyu zeminle birleşme hipotezi. Dolu, doğal sanat setiyle doğrulanmadı. | Açık düz nötr ve orta nötr üzerinde dış sınırı buldur. Panelin tamamını açma. |
| Kar, açık duman, beyaz dış parlama | Açıkta yarı saydam sınır kaybolabilir. | Aynı zoom ve konumda koyu/açık geçişi. Silgiye gerek olmayan parlama ile istenmeyen saçak ayrımını ölç. |
| Doygun mavi, turuncu, yeşil varlık | UI seçimi veya çim provasına benzer tonlarda karışma ihtimali. | Nötr boşluk ve şekilli seçim işareti. Aynı resim, aynı büyütme, yalnız çevre değişsin. Hex örnekleyicinin esas veriyi okumasını ayrıca doğrula. |
| Dama desenli, az renkli pixel art | Dama, grid ve örüntü aynı frekansta yarışabilir. Küçültülmüş ekran görüntüsü de renkleri karıştırır. | Düz zemine hızla geç, 1:1 ve 4× tam sayıda tekrar bak. Görselin kaynağıyla küçültülmüş rapor resmini renk ölçümünde karıştırma. |
| Yarı saydam HD ve 4K | [Geri okunan alfa](kanit/ihrac.png) teknik kanıt sunuyor. [Dar HD paneli](kanit/hd-dar.png) kırpma kararını saklayabiliyor. | Tam kadraj, merkezin 1:1 kesiti ve kırpılacak kenarı ayır. Contain boş alanı, Cover kesilen alanı sayıyla ve sınırla göstersin. Maskeyi çıktıya yazma. |

İlk denemede tuval ve kabuk temasını ayıran mevcut mimari yeterli. Tüm uygulamayı seçili görselden renklendirmek her seçimde çevreyi değiştirir ve adaylar arasında sabit karşılaştırmayı bozar. Monitör profili, fiziksel ölçek ve motorun filtrelemesi bu araştırmada ölçülmedi. [Açık Retina kabulü](../../../specs/mvp-01-single-image-production/11-real-size-view/tickets/01-view-at-1-1-while-editing.md) hâlâ ayrı iş.

## 6. Üç gelişim yönü

| Yön | Gerçekte ne değişir? | İlk bakış ve uzun kullanım | Maliyet ve sınır |
|---|---|---|---|
| A · Daha sakin çalışma alanı | Mevcut yerleşim ve palette metin rolleri, grup aralıkları, az kabartma ve daha net eylemler. | Daha temiz tarama, düşük öğrenme maliyeti. İlk boş projedeki kişilik kaybı büyük ölçüde sürer. | Küçük–orta. Yerel tekrarlar azalır, onay ve filtre ilişkisi ayrıca çözülmeli. |
| B · Sanatı izleyen çalışma alanı | A'nın temeli üzerine, görev değişse de aynı küçük resim, insan adı, kısa kimlik, ölçü, durum ve sıradaki eylem birlikte taşınır. Boş bağlamda küçük atölye detayı, sonuç geldiğinde kullanıcının sanatı. | İlk varlığa ulaşmak daha anlaşılır. Tekrarda seçilen nesne ve çıktı bağını korur. Hatalı kullanımda her yere fazladan bir başlık ekleyebilir. | Orta. Mevcut başlık ve inspector satırlarını değiştir. Yeni kalıcı şerit veya ikinci seçim deposu kurma. |
| C · İnceleme ağırlıklı stüdyo | Compare, Editor ve Export'ta geçici geniş inceleme, bağlamsal araçlar, azalan kalıcı panel. | HD ve uzun görsel incelemede daha ferah. Yeni kullanıcı eylemi bulamayabilir, sık geri dönüşte kip maliyeti var. | Büyük. Yalnız B sonrasında ölçülen alan kaybı sürerse dene. Onay ve taslak bilgisi gizlenemez. |

**Seçimim B.** A'nın okunurluk düzeltmelerini ilk parça olarak yaparım. B, uygulamanın başka bir görsel editörden ayrıldığı “bu çizim şimdi hangi aşamada ve oyuna hangi hâli gidecek?” sorusuna cevap veriyor. C'yi yalnız ihtiyaç kanıtlanırsa dar kapsamda eklerim. Sıcak griye toplu geçiş, yeni başarı moru, tam açık tema, sürekli akış şeridi ve yeni bir bileşen paketi için yeterli gerekçe yok. [Dış araştırma](referanslar.md) ayrı inceleme alanı, bağlamsal açıklama ve kimlik sürekliliğini destekleyen örnekler veriyor. [Modellerin ayrıştığı noktalar](modeller.md) hangi çözümleri neden elediğimi gösteriyor.

## 7. Uygulama sırası ve kabul ölçütleri

Öncelik kullanıcı hatasının etkisine, tekrar sıklığına ve kanıt gücüne göre verildi. Boyutlar ekip takvimi değil. Küçük tek yüzey, orta paylaşılan bileşen veya birkaç akış, büyük yeni yerleşim ve durum ilişkisi demek.

| Sıra | İş ve kullanıcı faydası | Yayılım · sistem uyumu · boyut | Bittiğini nasıl anlarız? |
|---|---|---|---|
| P0.1 | Onay hedefini ve teyitsiz sonucu açıkla. Yanlış kayıt beklentisini önle. | Grid, Review, Approval · yüksek · orta | Before, 32 kayıt/64 taslak, eski önizleme, belirsiz yanıt ve iptal ayrı sınanır. Etiket, küçük resim ve kaydedilen kimlik eşleşir. |
| P0.2 | Dock ve sabit eylemlerin incelemeyi örtmesini gider. | Pixel, HD, dar inspector · yüksek · orta | 760, 901, 1000, 1001, 1100, 1440 ve ara genişliklerde dock–canvas kesişimi 0. Klavyeden tüm araçlara ulaşılır. Odak sabit satır altında kalmaz. |
| P1.1 | Aynı eylemin iki adını kaldır, HD önceliğini durumdan türet. | Remap, Grid, HD, Variant · yüksek · küçük–orta | Remap'te tek kayıt anlamı. İkinci Request veya gizli otomatik onay oluşmaz. |
| P1.2 | Kritik yazı, zemin hedefleri ve durum çizgilerini ortaklaştır. | Tüm yüzeyler · yüksek · orta | Kritik rol 13–15 px denemesinde kesilme yok. Gerekli kontrast ve hedefler ölçülür. İlk bakışta görünür karşılaştırma ve raf sayısı kaydedilir. |
| P1.3 | Arama kapsamını ve seçimi görünür tut. | Shell, Library, detay, dönüş · yüksek · orta | Etiket yalnız açık kapsam değişiminde temizlenir. Sıfır sonuçta görünmeyen varlığa Export sunulmaz. |
| P1.4 | Hazır sonuçları, ihtiyaç duyan işi ve yerel kullanılabilirliği ayır. | Generate, Jobs, AI Connection · yüksek · orta | S4 hatası, kısmi başarı, bilinmeyen kota, çevrimdışı taslak ve yazma engeli farklı sonraki adımlarla tanınır. |
| P1.5 | Hedef görseli ve doğrulanmış teslimi ilk katmana al. | Compare ve Export · yüksek · orta | Dar ilk görünümde hedefe erişim, başarıda dosya ve R, hatada ilgili kontrol görünür. Kanıt bir hareketle açılır. |
| P2.1 | Boş Library'yi açılışa bağla, ilk kayıtla dekoru kaldır. | Proje ve Library · yüksek · küçük | İlk import veya üretim yavaşlamaz. Örnek nesne yanlışlıkla proje içeriği sanılmaz. |
| P2.2 | Nötr prova, odak ve geri bildirim deneyleri. | Görüntüleyiciler · orta · orta | Halo bulma ve renk eşleme iyileşiyorsa yaygınlaştır. Reduced motion'da aynı bilgi korunur. |
| Beklet | Tam ekran inceleme kipi, sıcak tema, kalıcı süreç şeridi. | Tüm kabuk · düşük–orta · büyük | Ancak önceki adımlardan sonra kalan ölçülebilir kayba yanıt veriyorsa yeniden değerlendir. |

**Sahiplik.** Sonraki geliştirmede [Tech Stack](../../../tech-stack.md) ve [yapı](../../../../structure.md) geçerli. Token, Button ve genel odak davranışı packages/ui'da. Candidate ve iş ilişkisi renderer'ın ilgili özelliğinde, mevcut form, Store ve Query değerlerinden türetilmeli. Pan, yakınlaştırma ve geçici çizim canvas sahibinde kalmalı. Kayıt doğruluğu, tekrar güvenliği ve PNG verisi Rust çekirdeğinin sorumluluğunda. Salt görsel değişiklik için yeni IPC veya kayıt formatı önermiyorum. [03–21 spec'leri](../../../specs/mvp-01-single-image-production) ve [kapsam sınırları](../../../prd/out-of-scope.md) korunuyor. Bu öneriler herhangi bir açık ticket'ı kapatmıyor.

## 8. Karar vermek için kullanıcı çalışması

**Önerilen deney, henüz yapılmadı.** Önce altı ilk kullanım ve altı düzenli oyun görseli üreticisiyle iki karşı dengeli oturum. Bu sayı keşif amaçlı. Küçük farklardan istatistiksel üstünlük çıkarmayın. A ve B'yi aynı görevlerin eşdeğer dosyalarıyla, sırayı değiştirerek karşılaştırın. İlk oturumun başında beş saniyelik tanıma, sonrasında 45–60 dakika ve 20 varlıkla tekrarlı çalışma. Aşağıdaki eşikler tasarım kararı için öneri, ölçülmüş başarı oranı değil.

1. **İlk bakış.** “İnternet yok. Elindeki PNG'yi nereden açarsın?” Yerel yolu bulma ve yanlış AI bağlantısı ziyaretini kaydet. Dekor tıklanabilir sanılırsa veya ilk doğru eylem gecikirse sadeleştir.
2. **Yanlış hedef.** 32'yi kaydet, 64'ü önizle, onaydan önce “Hangi boyut ve hangi aday kaydolacak?” diye sor. Tek bir yanlış onay veya kaybolan taslak bile tasarımı yeniden açar. Ek tıklama pahasına açık seçim gerekebilir.
3. **Kısmi başarı.** Üç hazır, bir başarısız işte hem yeni isteksiz çıkış hem yalnız S4'ü tekrarlama görevi ver. Kullanıcı başlatacağı istek sayısını söyleyebilmeli. Kazara istek artarsa eylem ağırlığını değiştir.
4. **Uzman tekrarı.** Etiketten aynı adlı iki varlığı bul, R2'yi seç, düzelt, geri dön, doğru sürümü yaz. Medyan görev süresi, gereksiz panel açılışı, kaybolan filtre ve yanlış sürümü say. Yanlış sürüm sıfır olmalı. Süre %10'dan fazla uzarsa ek adımları gözden geçir.
5. **Görsel doğruluk.** Karanlık ve açık sprite, ince uç, 1 px hale, desen, yarı saydam HD ve aynı paletle körleştirilmiş kusur bulma. Tam çözünürlükte sabit parlaklık ve renk profili kullan. İlk oturumda zeminleri, ikincide sırayı değiştir. Hatalı silme artarsa canlı çevreyi reddet.
6. **Uzun kullanım.** İlk ve son beş işte okuma için yakınlaşma, gereksiz geri dönüş ve kullanıcı beyanıyla 1–7 arası göz yorgunluğunu ayrı kaydet. Daha yüksek ilk izlenim puanı görev hatasını telafi etmez. Sesli düşünme denemesini süre tutulan tekrardan ayır.

İlk tasarım turuna dört örnekle başlarım. Boş Library, aynı isimli iki sonuçla arama, dar Grid'de uyuşmayan onay ve doğrulanmış PNG makbuzu. Aynı sistem bu dört durumda da açık ve karakterli kalıyorsa geri kalan yüzeylere yaymak için iyi bir temel vardır.
