# Üç koleksiyon, 40 ayrı inceleme

[Karar raporu](README.md) · [Ölçüm ve kanıtlar](kanit.md)

19 Aralık 2026. Kapsamı yalnız oturumda görünen adlarla belirlemedim. Yerel kurulum kaydındaki kaynak, commit ve skillPath alanlarını diskle eşledim. Listede görünmeyen afk, break, explain-interface, interface-review, state-machine, upskill, variant ve viewport-audit de bu sayıya dahil. Üç deponun o anki HEAD kopyasını ayrı dizine indirip aynı yoldaki ana SKILL.md dosyalarını bayt düzeyinde karşılaştırdım. Yardımcı dosyaların tümünün aynı olduğu sonucunu çıkarmıyorum. Yerel kurulumu değiştirmedim.

| Kaynak | Yerel → incelenen kaynak | Sonuç |
|---|---|---|
| [AI for UI](https://aiforui.dev/skills) | [8660ace](https://github.com/emilkowalski/skills/tree/8660ace) → [82d613b](https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills) | 22 kurulu. 21 aynı. ask-emil artık belirsiz referans sorularını [ui-research](https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills/ui-research) ile başlatıyor. Yeni skill web sayfasında da var, yerelde yok. Dış araştırmayı ayrıca yaptım. |
| [Interfaces](https://interfaces.dev/magazine/skills) → [yeni adres](https://interfaces.dev/skills) | [f8457b0](https://github.com/jakubkrehel/skills/tree/f8457b0f6c786ae1342d20ecd85ef8e332d652a2/skills) → aynı commit | Kurulu 17 dosya aynı. Sayfa 19 başlık gösteriyor. Better Design System ve Setup Design System için incelenen açık depoda ve yerel kurulumda çalıştırılabilir dosya bulamadım. |
| [Taste](https://www.tasteskill.dev/) | [952435f](https://github.com/Leonxlnx/taste-skill/tree/952435f) → [bada7b7](https://github.com/Leonxlnx/taste-skill/tree/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb/skills) | Tek kurulu giriş design-taste-frontend. [2.5.1 → 2.6.0](https://github.com/Leonxlnx/taste-skill/blob/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb/CHANGELOG.md) geçişinde çalışma panoları ve eleştiri kapsamı belirginleşmiş. Yeni depodaki taste-copywriting ve diğer yardımcı dosyalar kurulu sayılmadı. |

**Yöntem.** Bunlar komut satırından aynı şekilde çalıştırılabilen 40 program değil. Her biri için kendi yönergesindeki soruyu ayrı uyguladım. “Koşu” gerçek otomasyonu, “inceleme” yöntemle yapılan değerlendirmeyi, “sınırlı” yalnız uygulanabilir bölümünü, “dışı” ise neden sonuç üretmediğini belirtir. Yeni özellik kodlama, başka projeleri veya kişisel konuşmaları tarama, kalıcı tercih yazma, tasarımı yayına alma gibi adımlar yapılmadı. Aynı bulguya iki farklı açıdan bakılması ikinci bağımsız kullanıcı kanıtı sayılmaz.

## Interfaces

| # | Skill ve kapsam | İşlem, özgün sonuç ve öneri |
|---|---|---|
| 1 | better-interface · inceleme | Görsel, görev ve erişim sorunlarını aynı kararda birleştirdim. [Onay](kanit/onay.png) örneğinde puntoları büyütmek iki farklı sonucun aynı anda gösterilmesini çözmüyor. Önce onay kapsamı, ardından boyut. |
| 2 | better-colors · inceleme | Token çiftlerini ve ekran dağılımını ölçtüm. Etiket koyu zeminde yeterince ayrışabiliyor. Quiet ile zeminin küçük farkı ise seçim anlatmak için tek başına zayıf. Etkin satıra şekil ve yazı ekle, bütün paneli boyama. |
| 3 | better-typography · inceleme | Foundations ile DOM'u eşledim. 10 px kayıt durumu ve 11 px uygulanmamış önizleme ürün kararı taşıyor. Ölçüyü mono 14'e, açıklamayı Mitr 13–15'e çıkar. Sayaç ile durum aynı istisnayı paylaşmasın. |
| 4 | better-layout · inceleme | 760'ta başlık, şerit ve alt slotlar sığıyor ama [Prepared aşağıda](kanit/review-compare.png). Aynı yükseklikte önce hedef satırını göster. Genişte Source ve Prepared çiftini koru. |
| 5 | better-accessibility · inceleme | 18 px zemin hedefleri 4 px aralıkla 22 px merkez mesafesi veriyor. 24 px daireler kesişiyor. Tıklamayı 24–28'e taşı, görsel çipi 18'de tut. Seçim ve odak ayrı çizilsin. Tam bir ekran okuyucu testi yapılmadı. |
| 6 | better-writing · inceleme | [Belirsiz kayıt](kanit/17-unconfirmed.png) aynı anda teyit edilemedi ve değişmedi diyor. Bilgi sınırını koru. “We couldn’t confirm the save. Check the Library before retrying.” Doğrulanmış yazma hatasında daha kesin dil mümkün. |
| 7 | better-motion · inceleme | Generate formu ve sık tekrarlanan araç seçimi için süre bütçesi sıfır. Nadir bir panelin açılmasında mevcut 120 ms yeterli. Bekleme göstergesi için metin her durumda kalmalı. |
| 8 | better-ui · inceleme | Butonun kabartması basılabilirliği iyi taşıyor. Jobs'ta salt bilgi veren PNG, Turn ve Approval kutularının aynı ağırlığı gereksiz. Düz, hizalı özet satırları ile tek istisnayı kabart. |
| 9 | state-machine · koşu | Var olan denetim renderer'ında 105 durum. Onayda stale, başarısız ve belirsiz durumları ayırdım. [Stale](kanit/11-stale.png) için güncelleme önceliği iyi, aynı kalıp bekleyen taslağa anlamı değiştirilmeden kopyalanamaz. |
| 10 | break · sınırlı | Ayrı yeni bir uygulama sayfası kurmadan mevcut 17 Approval sahnesini aynı bileşen için karşılaştırdım. Uzun ad, yinelenen ad, eski önizleme ve kayıt hatası farklı sorunlar. [Yan yana kanıt](kanit.md#onay-durumları) belirsizliği açığa çıkarıyor. |
| 11 | variant · koşu | Asıl eksen araçların nerede yer tuttuğu. Aynı 760 px sahnede etiket, görünür araç sayısı ve inspector yüksekliği farklılaştı. Dört mevcut seçeneğin sonuçları [ölçümde](kanit.md). Seçim sentez aşamasında. |
| 12 | explain-interface · inceleme | Editor'da üst soy zinciri kaydı, orta araç satırı taslağı, sağ kart onay hedefini temsil ediyor. Üçü farklı zamanları temsil edebiliyor. Aynı “After” kelimesi bu ilişkinin tamamını açıklamıyor. |
| 13 | build-design · sınırlı | Paper 05.2 ile Jobs'u eşledim. Tasarımda Retry ve Review birlikte sağda. Çalışan üründe Retry ortada ve Review sağ altta. Eylem önceliği tasarımdan geliyor, mekânsal ayrılık uygulamada büyüyor. Yeniden kodlama kapsam dışı. |
| 14 | interface-review · inceleme | Güncel çalışma ağacında ürün diff'i yoktu. Önceki masaüstü değişiminin (abb2193c ilk ebeveynine göre) Dialog parçasını iki yönde okudum. Giriş/çıkış keyframe'lerinden geri çevrilebilir opacity/scale geçişine geçilmiş. Korunmalı. Bütün değişiklik için PR incelemesi değildir. |
| 15 | viewport-audit · koşu | Yalnız belge genişliğini kontrol etmek yetersiz. 1000 → 1001'de deneme CSS'i devreden çıkınca 48 px örtüşme geri geliyor. Tuvalin kullanılabilir iç genişliğini eşik yap. |
| 16 | upskill · sınırlı | Yerel ekip bilgisindeki boşluğu kontrol ettim. “Pencereye sığıyor” kontrolü “tuvali örtmüyor”u garanti etmiyor. Mevcut denetime geometrik koşul eklemek yeterli. Kişisel oturum madenciliği veya yeni skill yazımı yok. |
| 17 | afk · sınırlı | Açılış, üretim ve kurtarmada geniş fikir taraması yaptım. En küçük geri alınabilir deney, aynı içerikle boş Library başlığı ve araç sayısını değiştirmek. Özerk kod dalı açma ve ürüne değişiklik yapma talebin dışında. |

## AI for UI

| # | Skill ve kapsam | İşlem, özgün sonuç ve öneri |
|---|---|---|
| 18 | ask-emil · inceleme | Önce yerleşim kayması ile kesintiye uğrayan geçişi ayırdım. Filtreyle sütun kaybını fix-layout-shift, hızlı aç/kapatı interrupt-ui ile sınamak farklı kanıtlar üretti. |
| 19 | emil-design-eng · inceleme | Basma geri bildiriminde gölge kısalıyor. Bu malzeme dili marka değeri taşıyor. Sık kullanılan dock'ta ikinci bir zıplama ekleme. Basılı, seçili ve klavye odağını ayrı yüzlerle anlat. |
| 20 | apple-design · inceleme | useSettledPreviewInput sorgu bitimini ve 135 ms kabul zamanını kullanıyor. Bu gecikmeyi işleme ait tut. Sayı anında değişsin, son geçerli görüntü güncelleniyorsa eski olduğunu söylesin. Tüm girdiyi bekletme. |
| 21 | animate · sınırlı | Görsel karar önerisi olarak yeni açılan yardımcı yüzeyde opacity ve küçük ölçek geçişi, 120 ms, mevcut ease-out. Piksel önizlemesine ölçek animasyonu uygulama. Yeni animasyon kodu eklenmedi. |
| 22 | animation-vocabulary · inceleme | Yükleme döngüsü, durum geçişi ve doğrudan manipülasyonu isimlendirdim. “Daha canlı” talebini silgide gecikmesiz iz, kayıtta sonuç değişimi, menüde tersine dönebilir geçiş diye ayır. |
| 23 | animation-performance · inceleme | workbench.css dar başlıkta aramayı 34 → 150 px width ile genişletiyor. Yerleşim maliyeti riski. Önce komşu kontrol hareketi ve kare süresi izle. Takılma kanıtı veya FPS sonucu yok. |
| 24 | find-animation-opportunities · inceleme | Yeni hazır slotun yerinde bir defalık durum değişimi işe yarayabilir. Art Direction'da çalışırken sekmeye sıçratma veya sürekli ışık verme. Hızlı tamamlanan dört slotu tek özetle duyur. |
| 25 | choreograph · inceleme | Apply sonrası küçük resim, ölçü, kaydedilen aday kimliği ve Approve birlikte aynı sonuca bağlanmalı. Sırayla belirme arada eski hedefle eylem hissi yaratabilir. |
| 26 | review-animations · inceleme | Dialog içeriği opacity/scale, arka örtü opacity kullanıyor. Başlık araması farklı biçimde geometrisini değiştiriyor. Bütün geçişleri aynı eğriye zorlamadan önce bu istisnayı gözden geçir. |
| 27 | improve-animations · inceleme | Checking, Jobs spinner ve Library progress farklı sürelerde. Aynı anda görünürlerse yalnız halen çalışılan yüzeyde hareket bırakıp diğerinde metin ve sayıyı güncelle. Tek ortak sonsuz ritim de yorucu olabilir. |
| 28 | remove-animations · inceleme | Kaldırma adayım dar aramanın hover genişlemesi. Açılışın karakterini korumak için hareket şart değil. İş sürüyor bilgisini veren tek işareti silme. |
| 29 | interrupt-ui · koşu | %30 ve %70'te kapatma, yarıda geri açma, art arda beş tetik ve azaltılmış hareket sınandı. İki normal hız örneğinde sıçrama sinyali var. Odak kaybı sonucunu desteklemiyor. Ayrıntı [kanıtta](kanit.md). |
| 30 | fix-layout-shift · koşu | Soğuk açılış, arama ve slot gelişi ölçüldü. Filtre girdisinden sonraki yüksek değişim ile iş sonucu geldikten sonraki istemsiz oynamayı farklı sınıflandır. İkincisinde sabit yer ayır. |
| 31 | gestures · inceleme | Silgi izi ve pan işaretçiyi doğrudan izlemeli. Kalem bırakılınca sürüklenme veya momentum piksel kararını bozar. Pan sırasında çizim, tuval dışına çıkış ve bırakma için ayrı regresyon testi öneriyorum. Fiziksel tablet denenmedi. |
| 32 | break-ui · koşu | İki hasarlı kayıt, sağlam varlık ve uzun adlarla proje açtım. Sağlam çıktı korunuyor. Dar [bildirim](kanit/library-damaged.png) ekranı doldurabiliyor. Dosya listesini gerektiğinde açmak doğru. |
| 33 | prototype · koşu | Mevcut gerçek Editor prototiplerinde aynı Grid görevini ve dokuz araçlık klavye taramasını karşılaştırdım. Compact'ın erişilebilir adı kalıyor, görsel adı kayboluyor. Klavyeden bulunması yeni başlayan için tanınacağını kanıtlamaz. |
| 34 | pick-ui-library · inceleme | Ortak Button, Dialog, Tooltip ve araç bileşenleri mevcut. Sorun ikinci bir kütüphane gerektirmiyor. Mat zemin seçimini aynı paylaşılan seçiciye bağlama adayı olarak belirledim. |
| 35 | ask-sonner · inceleme | packages/ui içinde Sonner var. Renderer'da bu akış için bir toast çağrısı bulmadım. Export makbuzu ve teyitsiz onay kalıcı olmalı. Kopyalama geri bildirimi düğmenin yanında yeterli olabilir. |
| 36 | learn-taste · sınırlı | İstekteki kalıcı tercih adayı mevcut kimliği sürdürürken okunurluk ve karakter. “Daha fazla renk istiyor” sonucunu çıkarmadım. Başka görüşmelere veya tercih dosyalarına müdahale yok. |
| 37 | animate-expo · dışı | Expo ve React Native çalışma zamanı yok. UI thread worklet tarifi Electron'a doğrudan uygulanamaz. |
| 38 | mobile-native · dışı | 760 px macOS penceresi hâlâ fare ve klavye ile çalışılıyor. iOS güvenli alanı, dokunmatik geri sürükleme veya mobil gezinme kabul ölçütü değil. |
| 39 | write-swift · dışı | Kullanıcı yüzeyi SwiftUI ile yazılmamış. Swift concurrency veya native view refaktörü önerisi için dayanak yok. |

## Taste

**40 · design-taste-frontend · sınırlı inceleme.** Kurulu 2.5.1'in ayırt edici görsel, gerçek içerik, tutarlı kenarlar ve canlı ekran kontrolünü uyguladım. Açılış sahnesi fotoğraf stoğuna ihtiyaç duymuyor. Boş Library'ye bu sahneden yalnız küçük bir nesne ve mevcut pixel-edge malzemesi taşınabilir. Raf dolunca o nesne çekilir. Birinci ekran gösterisi, web bölümleri, shader ve tanıtım sitesi kontrol betikleri bu masaüstü işinin dışında. Yeni 2.6'nın pano eleştirisi kapsamı bu ayrımı destekliyor.

## Çelişki kararları

- Taste'in ayırt edici büyük görsel yaklaşımı ile better-layout'ın boşluk önerisi farklı anlarda yararlı. Açılışta büyük, boş raflarda küçük, inceleme alanında sıfır dekor.
- better-colors'ın tek dolu eylem önerisini kapsam üzerinden uygula. Beyaz aktif sekme mevcut konumu, mavi kontur seçimi ifade eder. Bunları turuncu eylemle eşdeğer sayma. Bir modal açıkken arkasındaki turuncu eylemi görsel olarak geri çek.
- apple-design'ın anındalık ilkesi ile ağır PNG hesabını ayır. İşaretçi ve alan yanıtı aynı karede, hesap hazır olduğunda tutarlı yeni görüntü. İşlem beklerken sonuç onayını yanlış hedefe bağlama.
- better-typography'nin ölçeği büyütme talepleri ile viewport-audit bulgularını birlikte uygula. Önce tekrar eden alanı azalt, sonra kritik metni büyüt. Aynı alana daha çok büyük etiket sıkıştırma.
- Variant seçenek üretir, karar vermez. Aşağıdaki kararı klavye erişimi, gerçek etiket, saklanan araç ve tuval örtüşmesi birlikte belirledi. [Sonuç](README.md)
