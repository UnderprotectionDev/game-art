# 10 — Pixel Grid Correction and Integer Scaling

## Problem Statement

Bulanık grid veya hatalı büyütme piksel çizimini oyunda bozuyor.

## Solution

Yerel araçlar pixel art görselini hedef piksel grid'ine oturtur ve tam sayı katlarıyla büyütür; bu işlemler AI işi açmaz.

## User Stories

1. Oyun geliştiricisi olarak hedef grid’i düzeltmek istiyorum. Böylece çizimi gerçek piksel hücrelerine oturtabilirim.
2. Oyun geliştiricisi olarak tam sayı katıyla büyütmek istiyorum. Böylece her pikselin rengini ve blok biçimini koruyabilirim.

## Implementation Decisions

Piksel işlemlerini Rust image/png ve ürüne özgü doğrulanmış algoritmalar yürütür. RGBA değerleri yerel çekirdekte korunur; sonuç dosyasını yeniden okuyarak test edilir. Editör etkileşimi Canvas 2D ve Pointer Events üzerinde, açık editörün durumu TanStack Store ile sahiplenilir.

### Correct the Pixel Grid

Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

Görsel hedef ölçüde tutarlı piksel bloklarına düzeltilir.

### Scale by an Integer Factor

Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.

### Uygulama kuralları

Özgün AI PNG ve hedef sprite ayrı tutulur. Önce varsa onaylı logical grid örneği, sonra görünür alanın X/Y pitch ve phase tahmini kullanılır; iki eksen ve blok tutarlılığı zayıfsa sonuç güvenilmez işaretlenir, kullanıcı grid ölçüsü/kaymasını düzeltir. Grid örnekleme sırasında görünür renkler alfa ağırlıklı değerlendirilir; grid uygunsa hücre merkezi/median, güvenilir grid yoksa [Source paletiyle örnekleme](#source-paletiyle-küçültme) kullanılır. İsteğe bağlı palet ve alfa eşiği ile 16×16, 32×32, 64×64, 128×128 exact hedef hazırlanır; oran korunur, saydam padding veya açıkça seçilen kırpma gösterilir; anlamlı siluet kesiliyorsa otomatik onay yoktur. Tam sayı büyütme nearest ile RGBA bloklarını çoğaltır; HD’de grid/palet zorlanmaz. Aynı kaynak ve ayarlarla yerel tekrar deterministiktir.

### Güvenilir grid yokken küçültme

> 25 Aralık 2026 kararı bu yöntemi varsayılan olmaktan çıkardı. Yöntem `colors: "all"` seçeneğinde ve yeni yöntemin ilk adımında aynen kullanılır. Bkz. [Source paletiyle küçültme](#source-paletiyle-küçültme).

Karar (22 Aralık 2026, [#136](https://github.com/UnderprotectionDev/game-art/issues/136)): güvenilir veya elle verilmiş grid yoksa her hedef piksel **keskinleştirilmiş alan örneklemesi** ile hesaplanır.

1. Hücrenin alpha ağırlıklı renk ortalaması alınır.
2. Aynı ortalama, hücreyi ve çevresindeki sekiz hücreyi kapsayan 3×3 alan için alınır. Hücre rengi bu alandan farkı kadar uzaklaştırılır: `hücre + (hücre − alan)`.
3. Sonuç, her kanalda hücredeki görünür Source piksellerinin en düşük ve en yüksek değeri arasında tutulur. Düz renkli hücre ve 1:1 Source aynen korunur. Hücrede bulunmayan parlaklıkta kenar izi oluşmaz.
4. Alpha keskinleştirilmez. Hücrenin kapsama oranı 0 veya 255'e kesilir. Açık alfa eşiği varsa o kullanılır.

Grid güvenilirse veya elle verildiyse hücre merkezi örneklemesi değişmez. Yeni yerel kayıtlar algoritma sürümü `4`, palet eşlemesinden sonra hazırlananlar `5` taşır. `1`, `2` ve `3` sürümlü kayıtlar okunmaya devam eder. Onaylı Revision'ın PNG'si ve sürümü değişmez. Kullanıcı ayar değiştirip yeniden hazırlarsa yeni yöntem kullanılır.

**Karşılaştırma.** Yalnız karakterlerden oluşan 14 gerçek pixel art Source kullanıldı: depodaki üç [arşiv karakteri](../../../../crates/core/tests/fixtures/real-grid/README.md) ve kullanıcının yerel Project'indeki 11 karakter. Mevcut ortalama, hücre başına baskın renk ve keskinleştirilmiş alan 32×32 ve 64×64'te yan yana kondu. Sütun sırası her satırda karıştırıldı. İki farklı sağlayıcının modeli yöntem adlarını görmeden ayrı ayrı sıraladı. İkisi de 28 satırın 28'inde keskinleştirilmiş alanı birinci seçti. Bu bir model değerlendirmesidir, kullanıcı tercihi ayrıca kaydedilmedi. Depoya yalnız arşiv karakterleri konur. [Yan yana örnek](evidence/issue-136-comparison.png)

- Baskın renk 32×32'de koyu konturu hücrenin rengi seçti ve gövdeleri siyaha boğdu.
- Source üzerinde kırpmalı keskinleştirme turuncu ve ten rengini sarıya kaydırdı. Keskinleştirme bu yüzden hücre ortalamasına uygulanır ve Source renk aralığıyla sınırlanır.

### Source paletiyle küçültme

Bulunan yatay ve dikey adım arasındaki oran 1,25'i aşarsa grid güvenilir sayılmaz. Düz renkli bir çizimin az sayıdaki kenarı her eksende farklı bir adıma denk gelebilir; sprite pikselleri ise karedir.

Karar (25 Aralık 2026): güvenilir veya elle verilmiş grid yoksa her hedef piksel, Source'un kendi renklerinden oluşan küçük bir paletten seçilir. Bu karar #136'daki "sonuç rengi keskinleştirilmiş alan rengidir" kuralının yerini alır. Neden: alan örneklemesi komşu renkleri karıştırır. Yumuşak kenarlı bir Source 64×64'te 735–1026 farklı renk alıyor ve bulanık görünüyordu.

1. **Temel renk ve alpha.** #136'daki keskinleştirilmiş alan rengi, kapsama ve alfa eşiği kuralları aynen hesaplanır.
2. **Palet.** Alpha değeri en az 200 olan ve sol ile üst komşusuna yakın pikseller düz alan sayılır. Renkler OKLab'da en uzak nokta seçimi ve 12 tur k-means ile gruplanır. Her merkez gerçek bir Source rengine çekilir. Rastgele sayı yoktur, eşitlik sırası bellidir ve yalnız temel IEEE işlemleri kullanılır. Aynı girdi her platformda aynı baytları verir.
3. **Seçim.** Her Source pikseli en yakın palet rengiyle etiketlenir. Hücrede `0,15 × kapsama − OKLab uzaklığı(temel renk, palet rengi)` değeri en yüksek olan renk seçilir. Yalnız hücrenin en az %15'ini kaplayan renkler ve en çok kaplayan renk adaydır.
4. **Yedek yol.** Görünür renk sayısı sınırı aşmıyorsa palet bu renklerin tamamıdır. Düz piksel 64'ten veya opak piksellerin %5'inden azsa palet bütün opak piksellerden, opak piksel de yoksa bütün görünür piksellerden kurulur.
5. **Kontur.** Source siluetinin büyük kısmında koyu ve iç bölgeye göre kontrastlı bir dış çizgi varsa, palet sınırı içinde gerçek bir Source kontur rengine yer ayrılır. Küçültmede çizginin kopan yerleri yerel kontura yakın bir palet rengiyle tamamlanır. Yalnızca sonuç siluetinin kenarındaki görünür piksellerin rengi değişebilir. Kenardaki renk benzer renkte bir iç komşuda görünmüyorsa korunur. Alfa maskesi ve iç pikseller değişmez.

**Renk sayısı (`colors`).** İsteğe bağlıdır: `16`, `24`, `32`, `48` veya `"all"`. `"all"` #136 sonucunu bayt bayt aynı verir. Alan yoksa seçim otomatiktir: küçültmede 32 renk, küçültme yoksa bütün renkler. 64×64'te 32 renk, 16, 24 ve 48'e göre `character-b` örneğinde en az yalnız kalan pikseli verdi. 32×32'de seçenekler arasındaki fark küçüktü.

**Kareyi doldurma (`trim`).** İsteğe bağlıdır, varsayılanı kapalıdır. Alfa eşiğini (varsayılan 128) geçen alan kırpılır, oranı korunarak ortalanır ve her yanda 1 px boşluk kalır. **Crop** seçili olsa da görünür alan bütünüyle hedefe sığdırılır. Genişliği veya yüksekliği 1–2 px olan hedefte o eksende boşluk yoktur. İçerik tam piksele hizalanır; böylece 1 px'lik çizgi ikiye bölünüp kaybolmaz. İçerik bu işlemle büyümeyecekse (örneğin kenarlara değiyorsa) özgün çerçeve hedefe sığdırılır. Tamamen saydam görsel saydam kalır.

**Crop uyarısı.** Yalnızca seçili ikili sprite alfa eşiğinde görünür kalacak Source pikselleri kırpma uyarısına dahil edilir.

**Grid ile ilişkisi.** Güvenilir veya elle verilmiş grid kendi hücre renklerini ve çerçevesini korur. `colors` ve `trim` uygulanmaz ve kayda yazılmaz. Hedef hücre sayısından farklıysa arayüz hücre sayısını önerir: kenar uzunluğu / pitch, en yakın tam sayıya yuvarlanır. Kenarda kesilen hücre satır veya sütun eklemez. Önizlemenin `sampling` alanı kullanılan yöntemi (`grid`, `area`, `palette`) ve `trim` sonucunu (`off`, `applied`, `notNeeded`, `empty`, `gridUnsupported`) bildirir. Değiştirilmemiş onaylı görselde bu alan yoktur.

**Sürümler.** Grid ile hazırlanan yeni kayıtlar `4`, `5` ve `6` sürümlerinde kalır. Grid olmadan hazırlananlar `7`, palet eşlemesinden sonra `8`, renk varyantından sonra `9` taşır. Eski kayıtlar kendi sürümleriyle okunur. Eski sürümde `colors` veya `trim`, yeni sürümde grid bulunan kayıt reddedilir. Onaylı Revision ayarları değişmedikçe PNG'sini ve sürümünü korur.

**Karşılaştırma.** Depodaki beş gerçek Source 32×32 ve 64×64'te karşılaştırıldı. Sütunlar: 32 eski, 32 yeni, 64 eski, 64 yeni. [Yan yana örnek](evidence/2026-12-25-source-palette-comparison.png) Değerlendirmeyi uygulayan model yaptı. Kör inceleme yapılmadı, kullanıcı onayı kaydedilmedi.

- Farklı renk sayısı 64×64'te 735–1026'dan 17–32'ye, 32×32'de 211–298'den 15–30'a indi.
- 64×64'te komşularından ayrı kalan piksel sayısı beş örneğin hepsinde azaldı.
- 32×32'de `character-b` daha kötü: ayrı kalan piksel 47'den 71'e çıktı. Yumuşak ara tonlar kaybolduğu için doku daha serttir.
- 32×32'de `unguided-gem` soldaki parlamanın bir kısmını, `character-c` yüzdeki açık tonu kaybeder.
- `uncertain-draft` 32×32'de `trim` ile yaka altında tek bir sarı piksel bırakır.

### Kaydedilmiş düzenlemeleri yeniden açma

Grid, seçili kaydedilmiş sonucun soyunu izler. Onaylanmamış Grid ve Integer Scale adımlarını geçip en yakın uygun girdiyi kullanır. Geçilmiş en yeni Grid tarifi başlangıç ayarlarını verir. Yeni tarif ve Grid önizlemesi çözümlenen girdi kimliğini taşır. Hazırlanmış önizleme onayı, kullanıcının açtığı sonucu ve tarifin girdisini ayrı ayrı doğrular. Silgi, arka plan, renk varyantı ve palet eşlemesi gibi piksel düzenlemeleri Grid girdisinde korunur. Renk varyantı içeren yeni Grid tarifleri sürüm `6`, grid yoksa `9` kullanır.

Integer Scale sonucunda yeni bir katsayı seçilirse aynı ölçeklenmemiş girdi yeniden büyütülür. Yeni tarifin girdisi ve ölçüsü bu adıma aittir. Ölçeklenmiş ölçü, Alpha önizlemesi ve onay için geçerli ölçüdür. Eksik veya hasarlı PNG Grid ve Scale işlemlerinde dosya hatası verir. Geçerli fakat Grid hazırlığı gerektiren ölçek girdisi hazırlık hatası verir.

Pixel art olarak kaynak ölçüsünde içe alınan ve her kenarı en fazla 128 px olan görsel Scale'e doğrudan girdi olur. Aynı ölçüyü koruyan Alpha, silgi, palet ve arka plan ayırma sonuçları kendi kaydedilmiş piksellerinden ölçeklenir.

Onaylı ölçeklenmiş bir Revision'da katsayı değiştiğinde Scale, tarifte ölçeklenmemiş piksel girdisini tutar. Yeni Candidate'ın soy kaydı düzenlemeye açılan Revision'ı gösterir. Bu Revision'da Grid uygulanırsa Grid girdisi de Revision'a bağlanır. `library.record.scaleInput` alanı varsa çözümlenen `base` sonucunu ve uygulanmışsa `savedFactor` katsayısını verir.

### Editörde Grid ve Scale

- Grid tespit edilmediyse pitch ve phase alanları boş kalır, **Auto** gösterir. Uydurma bir değer yazılmaz. Phase, geçerli bir pitch girilince açılır. **Back to automatic** elle girilen grid'i, **Reset** bütün ayarları başlangıca döndürür.
- Grid yoksa veya **Area sampling** seçiliyse **Colors** ve **Fill the frame** görünür. Grid hücreleri belirliyorsa ikisi de gizlenir. Seçili ya da miras alınan palet varken renkleri palet belirler, **Colors** gizlenir.
- Her kayıtlı adım Undo ve Redo ile gezilir. Adımlar dosya silmez, yalnız açık editörün gösterdiği sonucu değiştirir.
- Önizleme kayıtlı sonuçla aynı piksellere sahipse Apply kapalıdır. Integer Scale için grid hazırlığı gereken görsel, pikselleri değişmese de ilk grid'ini kaydedebilir.
- Scale her zaman ölçeklenmemiş girdiden başlar. **Remove scale** bu girdiye döner ve kendi adımıdır; Undo kaldırılan ölçeği geri getirir. Açık oturumda ölçeklenmemiş girdisi bulunmayan bir Revision'da aynı düğme **Back to 64×64** adını alır ve Grid'i o ölçüyle açar.
- Ölçeklendikten sonra düzenlenen sprite **Bring back to 64×64** ile kendi ölçüsüne döner. Her blok tek bir renk ve alfa değeri taşıyorsa yarı saydamlık ve 16 bit kanallar dahil bütün RGBA değerleri aynen korunur. Birden çok RGBA değeri içeren blokların sayısı ve gerçek sonuç önizlemede gösterilir. En sık RGBA değeri seçilir, eşitlikte merkez pikseli önceliklidir. Merkez eşitliğe katılmıyorsa eşit değerlerin RGBA sırası belirleyicidir. Kullanıcı **Apply 64×64** ile sonucu kaydeder veya **Cancel** ile önizlemeyi kapatır. Sonuç, girdisi düzenlenmiş ölçekli sprite olan sürüm 1 `removeIntegerScale` tarifini taşır ve **Scale removed** adımı olarak görünür.
- **Fill the frame** yalnız sprite pikseli başına en az 2 Source pikseli varsa açılabilir. Hedefin uzun kenarı en fazla 32 px ve oran en az 16 ise panel ince parçaların kaybolabileceğini söyler.
- PNG'si okunamayan sonuçta Scale uygulanamaz; panel **Try again** sunar. Geçersiz hedef ölçüde son geçerli önizleme **last valid size** olarak kalır.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- 32×32 temizlenmiş sprite 64×64'e çıkarılır ve tekrar açılan PNG'de her kaynak pikselin aynı RGBA değerli 2×2 blok olduğu doğrulanır; grid ve ölçek işlemleri AI isteği oluşturmaz.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Grid ve ölçek testleri için piksel konumları ve RGBA değerleri bilinen örnekler hazırlanır. Faz 08’in palet örneği uygun olduğunda yeniden kullanılabilir.

## Out of Scope

- Otomatik grid tespiti ve belirsizlik ölçütü örneklerle doğrulanacaktır. HD'ye bu dönüşümler kendiliğinden uygulanmaz.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Correct the Pixel Grid](tickets/01-correct-the-pixel-grid.md)
- [02 — Scale by an Integer Factor](tickets/02-scale-by-an-integer-factor.md)
