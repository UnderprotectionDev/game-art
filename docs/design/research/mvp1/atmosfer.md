# Görsel inceleme · GameArtCraft neden kasvetli geliyor?

[Mevcut ekran ve geçici görsel denemeler](karsilastirma.html) · [Ana rapor](README.md) · [40 skill’in bu turdaki katkısı](atmosfer-skiller.md)

**Önerim mevcut pencere yapısını korumak.** Sidebar, üst araçlar, yerel arama, raf, liste ve Import yerinde kalsın. Öncelikle kullanıcının karşısına çıkan boş alanı tasarlayın, tarif yazdığı alanı rahatlatın ve görselin renklerini değerlendirdiği zeminleri tutarlı hâle getirin. Ürün kaynaklarında değişiklik yok.

## 1. Sidebar ve üst araçlar

[Güncel Library](atmosfer/current1440.png) → [yalnız orta alanda deneme](atmosfer/G1440.png). Aynı Electron oturumunda ölçtüm. Deneme sadece boş alanın içine projeye ait [kutu çizimini](../../../../apps/desktop/src/renderer/assets/project-card-box.png) alıyor, başlık boyu ile yardımcı yazı tonunu değiştiriyor. İlk deneylerin bir kısmında üst araçları gizleyerek etkilerini ayrıca ölçtüm. Bunları önerilen sürümden ayırdım.

| Pencere | Mevcut ve önerilen denemede sidebar | Sidebar’da farklı piksel | Üst araç çubuğu |
|---|---|---:|---|
| [1440 × 900](atmosfer/G1440.png) | 228 × 818, solda | 0 | 1201 × 78 |
| [1100 × 760](atmosfer/G1100.png) | 228 × 678, solda | 0 | 861 × 78 |
| [760 × 550](atmosfer/G760.png) | 760 × 83, üst sırada | 0 | 749 × 122 |

[Ham karşılaştırma](atmosfer/sabit.csv). Üst araçların koordinat ve boyutları aynı. Geniş iki kayıtta araç çubuğunda 8 ve 10 piksel fark var. Nedeni belirlenmedi. [Mevcut CSS](../../../../apps/desktop/src/renderer/features/library/ui/library-gallery.css#L1592) 1000 px altında sol sütunu 200 px’e indiriyor, 850 px ve altında üst sıraya geçiriyor. [Mevcut dar ekran](atmosfer/current760.png) zaten böyle. Sağ ayrıntı panelinin dar pencerede kapanması da ayrı bir mevcut kural.

## 2. Kasvetin tek nedeni koyuluk olsaydı açılış da çalışmazdı

[Açılış](atmosfer/launch.png), [boş proje](atmosfer/empty.png), [içe aktarma](atmosfer/import.png) ve [ilk raf](atmosfer/shelf.png) aynı koyu görsel dilde. Değişen şey, gözün tutunduğu biçimlerin ölçeği ve ritmi.

| Ekran | Tam #232323 | Çok az ayrıntılı bölge | Belirgin yerel fark içeren bölge |
|---|---:|---:|---:|
| Açılış | %53,2 | %34,2 | %55,3 |
| Boş Library | %73,6 | %69,4 | %20,6 |
| İçe aktarma tamamlandı | %52,8 | %33,1 | %40,8 |
| İlk varlıkla Library | %53,4 | %50,6 | %31,4 |
| [Art Direction](kanit/palet.png) | %33,0 | %31,7 | %44,7 |
| [Dört aday](kanit/karsilastir.png) | %11,4 | %15,0 | %66,1 |

**Yeni bulgu.** Açılış ile tek varlıklı rafın ana gri oranları neredeyse aynı. Açılışta köprü, ağaç, ev ve kalem farklı boyutlarda bir bütün oluşturuyor. Rafta konturların çoğu çevredeki araçlarda toplanıyor. İlk ürün sol üst köşede küçük bir nesne olarak duruyor. Ekran genelinde gri azalsa da rafta 888 × 528 px kesintisiz koyu alan oluşuyor. Boş projede merkezdeki mesaj boşluğu ikiye ayırdığından aynı ölçütün en büyük dikdörtgeni %28,3. İlk varlıkta %36,2. [Gerçek bir arama örneğinde](kanit/ara.png) de %32,3. İlk onaydan sonra arayüzün daha boş algılanması bu nedenle mümkün. Bu bir kullanıcı testi sonucu değil.

**Ne yapardım?** İlk boş durumda proje oluştururken görülen kutuyu geri getirirdim. İlk sonuçtan sonra kutu çekilir. Rafta gerçek görsel ve adı öne çıkar. Tek varlıklı halde [rafın](../../../../apps/desktop/src/renderer/features/library/ui/library-gallery.css#L577) başından sonuna uzanan 12 px koyu çizginin uzunluğunu dolu içerikle sınamayı öneriyorum. Görünmeyen devam varsa mevcut taşma ipucu korunmalı. Kartların sırası, koordinatları, seçili durum ve Fit tercihi değişmemeli. Bu son raf fikri henüz uygulanıp ölçülmedi.

**Karşı deney.** [A](atmosfer/A1440.png) yalnız ortadaki griyi #333’e açtı. Belirgin yerel fark taşıyan hücre oranı yine %20,6 kaldı. [B](atmosfer/B1440.png) üst araçları çekip merkezi büyüttü. Düz alan oranı %70,6’ya çıktı. [C](atmosfer/F1440.png) aynı sadeleştirmeye kutuyu ekledi. Dar pencerede [ilk çizim boyu](atmosfer/C760.png) çevrimdışı notunu aşağı itti. [Küçültünce](atmosfer/F760.png) not geri geldi. **G tercihimin** nedeni aynı karakteri arama ve görünüm kontrollerini yerinden oynatmadan vermesi. Kısa pencerede dekorasyonu hiç göstermiyor. Kutu yalnız gerçekten yeni projeye ait. Boş filtre, hasarlı kayıt ve çevrimdışı bağlantı uyarısına aynı görseli koymak nedeni gizler.

## 3. Generate boşken en geniş alan en az bilgi taşıyor

[1440’ta ilk görünüm](atmosfer/generate.png) üzerinde tam #141414 olan pikseller ekranın %64,7’si. [Tarif ve profil bulunan başka örnekte](kanit/uret.png) %64,8. Bu sırada yazılan fikir 54 px yüksekliğindeki alanda okunuyor. [1920’de](atmosfer/pixel1920.png) boş sahne 1500 × 942’ye çıkıyor ama tarif alanı 366 × 54’te kalıyor. [1100’den](atmosfer/base1100.png) 1920’ye hedefin iç ölçüsü de 380 × 380’de kalıyor. HD’de [16:9 oranının korunması](atmosfer/hd1920.png) iyi bir karar. [Ölçüler](atmosfer/yerlesim.csv) içerik kutularını gösteriyor. 760’ta dar düzen dikey aktığından sahnenin tamamı ilk ekranda görünmüyor.

**Yeni bulgu.** [Tarif alanı](../../../../apps/desktop/src/renderer/features/generation/ui/generation-composer.css#L254) elle uzatılabiliyor. Başlangıçta 13 px harf, 19 px satır ve 54 px iç yükseklik var. 131 karakterli dört satır yazınca [nesnenin adını içeren ilk satır](atmosfer/base1440.png) yukarı kaydı. Kullanıcı aynı anda “131 / 8192” sayacını okuyabiliyor. En çok ihtiyaç duyduğu cümlenin yerini tekniğe ayrılan bilgiler alıyor.

| 1100 × 760 deneyi | Yazı alanı / içerik | Ayarlar panelinde görünmeyen yükseklik |
|---|---|---:|
| [Güncel](atmosfer/base1100.png) | 54 / 89 px | 36 px |
| [D · Büyük yazı ve aralık](atmosfer/D1100.png) | 112 / 112 px | 122 px |
| [E · Yüksekliğe uyarlanan](atmosfer/E1100.png) | 100 / 100 px | 5 px |

[1440 × 900 E](atmosfer/E1440.png) dört satırı 15/22 ile 112 px’te gösteriyor, alt panelde taşma yok. 1100 × 760’ta 14/20, 100 px ve sıklaştırılmış bölüm boşlukları kullanıldı. Kısa pencerede Start from üst etiketi de deneyde gizlendi. **Öneri** form alanlarını veya başlıkları kaldırmadan önce 3–4 satıra kadar içerikle büyümeyi sınamak. Dört satır boyunca her tuşta buton konumu değişmemeli. Tam genişleme dar ekranda isteğe bağlı olabilir. Kullanıcı yükseklik tercihi yaptıysa öncelik ona verilmeli.

**Sahne kararı.** Boşken gerçek görüntüleme zemini henüz gerekli değil. E’de hedef dikdörtgeni #191919, etrafı #232323 yaptım. #141414 oranı %64,5’ten %6,3’e indi, düz alan oranı %51,9’dan %53,1’e çıktı. Bu sonuç griyi açmanın tek başına tekdüzeliği gidermediğini gösteriyor. Kesikli kenar dosya bırakma daveti gibi okunabilir. Bu hipotez için tek parça ince çerçeveyi denedim. Gerçek görsel gelince sahne çevresi nötr kalmalı. D ve E birden çok değişken içeriyor, ölçülen okunurluk farkını yalnız renge bağlamıyorum.

## 4. Aynı sanatın arka planı üç yüzeyde farklı

32 × 32 test PNG’sinde sekiz eşit şerit kullandım. İlk şerit tam saydam, sonraki üçü koyu gri, sonra yarı saydam beyaz ve siyah, son ikisi opak yeşil ile açık gri. İçe aktardım, onayladım, AI edit önizlemesini açtım ve PNG olarak dışarı yazdım. Onaylı PNG ile teslim PNG’si bayt düzeyinde aynıydı. [Ölçüm tablosu](atmosfer/zemin.csv) 12 durumun her birindeki örnekleri içeriyor.

| Prova | [Editör True size](atmosfer/ed3.png) | [AI edit](atmosfer/ai3.png) | [Export](atmosfer/ex3.png) |
|---|---|---|---|
| Koyu | #1C1C1C | #141414 | #141414 |
| Açık | #D9D9D9 | #E9E4D8 | #D9D9D9 |
| Yeşil | #5E7D4A | #5E8C31 | #5E7D4A |
| Yeşil üstünde yarı saydam beyaz | #B2C1AA | #B2C79F | #B2C1AA |

1. [AI edit açık](atmosfer/ai2.png) ve [Export açık](atmosfer/ex2.png) arasında gri kenarın farklı görünmesi mümkün. Testte opak gri sabit kaldı. Saydam beyazın ölçülen rengi #F5F2EC ve #EDEDED oldu. Bu, çevreye bağlı algıya ek olarak gerçek ekran bileşimindeki fark.
2. AI edit’te büyük görselin zemini dört seçimle değişti. Hemen altındaki [1× örneğin](../../../../apps/desktop/src/renderer/features/generation/ui/generation-composer.css#L1062) ilk şeridi dört kez #333333, yarı saydam beyazı dört kez #A0A0A0 kaldı. Sanatçı hem boyutu hem zemini aynı anda karşılaştırıyor. Küçük örneği seçili zemine bağlayın veya sabit prova olduğunu yazın.
3. [Export koyu düğmesi](../../../../apps/desktop/src/renderer/features/exports/ui/export-workspace.css#L277) #1C1C1C, uyguladığı yüzey #141414. [Editörün](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor.css#L1138) koyu düğmesi kendi zeminiyle eşleşiyor. [Generate](../../../../apps/desktop/src/renderer/features/generation/ui/generation-composer.css#L673) ortak renkleri kullanıyor. Üç farklı yerde aynı isimli matların birbirinden kopması yeni bir ton eklenerek çözülmez.
4. Bilerek seçilmiş #5E7D4A şeridi yeşil Export zemininde saydam alanla aynı görünüyor. Aynı durum açık gri için de var. Bu örnekler sorunun gerçekleşebileceğini gösteriyor, yaygınlığını ölçmüyor. Dama ve ters açıklıkta ikinci bir prova erişilebilir kalmalı.

**Ortak sistem.** Düğme, büyük sahne ve 1× örneği aynı renk tanımından beslensin. Başlangıç için açıkta nötr #D9D9D9, koyuda #141414, oyundaki çim provasında #5E7D4A’yı deneyin. Krem ve daha doygun yeşil gerçekten farklı oyun bağlamları için kullanılıyorsa adlarını ayırın. Kabuk grisini sıcaklaştırarak bu problemi büyütmeyin. [Krita](https://docs.krita.org/en/user_manual/introduction_from_other_software/introduction_from_photoshop.html) tema ve tuval çevresini ayrı ayarlar olarak ele alıyor. Buradaki ders de aynı ayrım.

## 5. Küçük görsel kararlar biriktikçe

**Bir ekranda çok fazla yazı rolü var.** Aynı oturumda [ölçülen](atmosfer/yazi.csv) doğrudan metin içeren 39 öğede 24 stil birleşimi, tek varlıklı rafta 69 öğede 35, Export’ta 131 öğede 40 birleşim buldum. Bunlar farklı font sayıları değil. Aile, boy, ağırlık ve renk dörtlüleri. Birleşimlerin bir kısmı haklı durum farkları. Başlık, görev cümlesi, teknik değer ve ikincil ipucunun görsel olarak birbirinden öğrenilebilen roller olmasını hedefleyin. Dekoratif kalınlığı ana başlıkta tutun. Sayı ve dosya kimliğindeki mono karakteri koruyun. [Piepenbrock ve arkadaşlarının çalışması](https://pubmed.ncbi.nlm.nih.gov/25141597/) küçük yazıda açık zemin üzerine koyu harfin deneysel avantajını bildiriyor. Buradan tüm uygulamanın temasını tersine çevirme sonucu çıkarmıyorum. Öncelik koyu zemindeki küçük, sürekli okunan metinler.

**Işıklı yüzeyler araçlarda toplanıyor.** Boş Library’de beyaz zeminli Library, Fit ve Shelves aynı anda etkin. Generate’de ana sekme ve Text only beyaz, Pixel art, 32 ve Transparent daha koyu seçili. Kullanıcı aynı seçili durumun iki ayrı şiddetini öğreniyor. [B denemesinde](atmosfer/B1440.png) 5 × 5 açık nötr piksel merkezleri 1965’ten 1135’e indi. Bu ölçüm algılanan önem veya göz takibi değil. 04 için Fit ve Shelves düğmelerinin beyaz, kabartmalı seçimi korunacak. 05 için mevcut palet seçimi, kartlar ve renk etiketleri olduğu gibi kalacak. Klavye odağı ayrı kalsın.

**Ürün en karakterli anlarından birini yalnız bir saniye gösteriyor.** [İçe aktarma](atmosfer/import.png) kamera, baskı, asılı görsel ve yerel kayıt ilişkisini kuruyor. [ImportComplete](../../../../apps/desktop/src/renderer/features/candidates/ui/import-confirmation.tsx#L312) devamı 1000 ms sonra çağırıyor. Bu kısa duruma iki uzun kimlik, iki kayıt durumu ve bir geçiş metni eklenmiş. Süreyi uzatmayın. Kimlikleri kalıcı kayıtta erişilebilir tutun. Burada dosya adı ve “Saved locally” yeterli olabilir. Kutu, baskı ve raf aynı nesnenin çalışmaya girişini anlatabilir. Ekrana sürekli dekor veya hareket eklemek gerekmiyor.

## 6. Öncelikler

| Sıra | Değişiklik | Kazanç ve risk | Kapsam |
|---|---|---|---|
| 1 | Matları küçük ve büyük görünümde eşleştir | Alfa ve renk değerlendirmesinde güven. Mevcut farklı oyun zeminleri gerekiyorsa adlandır | Ortak sistem, orta |
| 2 | Tarif alanını rahatlat, kısa pencereyi ayrıca sınamaya devam et | İlk satır görünür. Genel büyütme alt ayarları itiyor | Generate, küçük–orta |
| 3 | Boş Library G, mevcut kutu ve korunmuş araçlar | Kimlik sürekliliği. Yeniden açan kullanıcıya örnek içerik izlenimi vermemeli | Library, küçük |
| 4 | Bir ve birkaç varlıkla rafın dengesini ayarla | Sonuç ağırlık kazanır. Deneyimli kullanıcının uzamsal belleğini bozmayın | Library, orta |
| 5 | Yerel seçimler, yazı rolleri ve işlem mesajlarını sadeleştir | Tarama kolaylaşabilir. Tek tip hâle getirip önemli ayrımları silmeyin | Ortak bileşenler, orta |

Bu sıralama görsel tasarım içindir. [Önceki araştırmada](devam.md) doğrulanan taslak kaybı ve yanlış 1× ölçek önceliğini koruyor.

**Sonraki doğrulama.** İlk kez kullananlara boş raf ile filtre sonucu boş rafı karışık gösterin. Hangi ekranda yeni içerik oluşturmaları gerektiğini sorun. Deneyimli kullanıcıyla aynı dört satırlık tarifi üç pencere yüksekliğinde düzenleyin. İlk satıra dönüşü, panel kaydırmasını ve yanlış değiştirilmiş ayarı kaydedin. Yarı saydam testte küçük örnekle büyük görseli aynı zeminde ve ayrı zeminlerde karşılaştırın. Tahmin edilen kenar ile dışarı yazılan alfa değerini karşılaştırın. Görsel beğeniyi ilk bakışta ve 20 görselden sonra ayrı sorun.

## Kanıt sınırları

19 Aralık 2026, f353a1b1. Beş tamamlanmış arka plan Electron koşusu, geçici proje ve sahte bağlantı. Bir renk yolculuğu, dört boyutlu yerleşim taraması, iki CSS deneme turu ve ilk yapıyı koruyan kontrol. Ürün kodu değiştirilmedi. Deneme CSS’i sadece geçici pencerede uygulandı. Gerçek AI isteği, fiziksel ekran kalibrasyonu, insanlarla göz takibi veya yorgunluk testi yapılmadı.

[Alan verisi](atmosfer/alan.csv) 1440 × 900 kayıtları kapsar. Gömülü ICC profilini sRGB’ye dönüştürerek ölçtüm. 60 × 60 hücrede en çok değişen RGB kanalının aralığı en fazla 8 ise düşük, en az 85 ise belirgin yerel fark saydım. Kalanlar ara grupta. En büyük koyu dikdörtgen, tamamı kendi içinde düz, kanal farkı en çok 4, en parlak kanalı 65’ten küçük 8 × 8 karelerin oluşturduğu alan. Farklı düz kareler bitişik olabilir. Açık nötr sayımında bütün kanallar en az 200 ve aralık en çok 8. 5 × 5 komşulukta tamamı aynı koşulu sağlayan merkezleri ayrıca saydım. Görsel, yazı ve arayüz birlikte. [Rosenholtz ve arkadaşları](https://pubmed.ncbi.nlm.nih.gov/18217832/) görsel karmaşayı ölçmek için birden çok yöntem tanımlıyor. Buradaki basit eşikler o yöntemlerin uygulaması veya bilimsel yorgunluk puanı değildir.
