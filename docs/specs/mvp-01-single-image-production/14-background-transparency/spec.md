# 14 — Background Removal and Alpha Thresholds

## Problem Statement

Saydamlık eşiği yükseltildiğinde ince ayrıntılar kaybolabiliyor.

## Solution

Opak fon yerel olarak ayrılır. Gerçek saydamlığı olan adaylarda Alpha doğrudan açılır. Eşiği düşürmek, ince ayrıntıyı aynı ölçüdeki eşik öncesi PNG’den geri getirir.

## User Stories

1. Oyun geliştiricisi olarak arka planı kaldırmak istiyorum. Böylece şövalyeyi farklı zeminlerde kullanabilirim.
2. Oyun geliştiricisi olarak eşiği önceki kaynaktan yeniden uygulamak istiyorum. Böylece kaybolan kılıç ucunu geri getirebilirim.

## Implementation Decisions

### Remove the Background

Bir görselin arka planı ayrılır. GPT Image mı yerel araç mı kullanılacağı ve ince ayrıntıyı koruyan ara görselin elde edilmesi deneyle belirlenecektir.

Adayın arka planı kaldırılarak saydam görsel elde edilir.

### Adjust the Alpha Threshold from the Preserved Source

Eşik her değiştiğinde korunmuş eşik öncesi yerel görselden hesaplanır; kesilmiş ince kılıç ucunu geri görmek için AI'ya yeniden başvurulmaz.

Eşik geri çekildiğinde kaybolan ince ayrıntı yeni üretim işi açmadan geri gelir.

### Decide the Background Removal Method

Native alfa korunur. Opak kaynak için yerel fon ayırma kullanılır. 14.03 profil ve eşik öncesi kaynak yöntemini ince ayrıntılı ve çok parçalı örneklerle değerlendirir.

### Uygulama kuralları

Gerçek saydamlık decode edilen piksel değerlerinden belirlenir. Gerçek saydamlığı olan kaydedilmiş bir sonuç, doğrudan Alpha işlemine girdi olabilir. Saydam PNG'deki ayrı ve soluk parçalar işlemi engellemez. Hiçbir pikseli değiştirmeyen alfa işlemi sunulmaz; aynı görselin ikinci kopyası kaydedilmez. Eşik yalnız alfa değerlerini ikili değerlere dönüştürür. Opak fonun otomatik ayırması hâlâ border-connected yöntemini kullanır ve belirsiz ayrımları reddeder. VFX ve glow için seçilen degradeli alfa profili ikili eşiği desteklemez.

Alpha önizlemesi, aynı istekle kaydedilen PNG ile byte düzeyinde aynıdır ve seçili görselin ölçüsünü kullanır. Grid → Integer Scale → Alpha akışında bu ölçü büyütülmüş sonuçtur. Apply tek bir yerel Candidate kaydeder ve o adımın eşik öncesi PNG'sini saklar. Eşiği kaydedilmiş sonuç veya onun birebir onay kopyasında yeniden ayarlamak bu PNG'den başlar. Aradaki Grid, Scale veya başka bir piksel düzenlemesinden sonra açılan Alpha işlemi o düzenlemenin güncel piksellerinden başlar. Yeni arka plan ve eşik tarifleri sürüm `3`, çevrelenmiş alanları da silen tarifler sürüm `4` kullanır. Önceki iki adımlı tarifler okunur.

Cutout, düz fonda yumuşak kenarı veya JPEG gürültüsü olan görsellerde renk uzaklığını kendisi seçer. Rust artan değerleri 48'e kadar dener. Tek parça bırakan en küçük değeri, böyle bir değer yoksa en az parça bırakan değeri `suggestedTolerance` olarak bildirir. Sıfır yeterliyse alan gönderilmez ve sonuç eskisiyle aynıdır. Silinen bölgede, fon rengine yakın piksellerden 8 pikselden uzakta 5×5 dolu bir alan varsa değer çizimi yiyor sayılır ve arama durur. Yumuşak kenar ve JPEG gürültüsü bu alanı doldurmaz. Kısa kenarı 200 pikselden küçük görsellerde tek bir açık renkli piksel bile korunur. Seçilen değer düzenlenebilir.

Cutout'tan sonra görselde kalan fon rengi ayrıca aranır (`leftover`). Çizimin içinde kalan alanlar **N enclosed areas left**, siluetin en az %20'sinde kalan fon kenarı **Background edge left** olarak bildirilir. Kenar yalnız inceyse ve hemen arkasında belirgin biçimde farklı bir renk varsa fon kalıntısı sayılır; beyaz bir karakterin kendi rengi uyarı vermez. Kenarı kalmış bir Cutout’tan yapılan sprite, kenardaki son fon pikseli de silinene kadar uyarır; büyük görselde kapalı alanlar Cutout’un kendi renk mesafesiyle aranır. Vurgu iki zıt renkte çizgilidir, her renkteki çizimde görünür. Inspect'teki **Background** satırı aynı sonucu gösterir ve **Review** ile Cutout'u açar. Cutout kalan yeri After'da vurgular; **Open Eraser** ve **Go back before Cutout** sunar. Bilerek bırakılan alan onayı engellemez.

Ayırma reddedildiğinde Cutout nedeni ve sonraki adımı yazar: renk uzaklığı düşük veya yüksek, seçilen renk kenar rengi değil ya da kenara başka bir şey değiyor.

Çizimin çevrelediği fon rengindeki alanlar sayılır, After’da vurgulanır ve kendiliğinden silinmez. **Remove enclosed areas** açılırsa Apply bu alanları da siler. Kapalıyken uygulanırsa adım adı kalan alan sayısını taşır, Cutout paneli de **Undo and choose again** ile seçime geri götürür. Renk veya uzaklık değişince seçim kapanır. Kısa kenarın 1/200’ünün karesinden küçük lekeler alan sayılmaz. Bu seçimi taşıyan tarif `removeEnclosed: true` ve sürüm `4` ile saklanır. Seçim kapalıysa tarif sürüm `3` olarak kalır.

Kaynak ölçüsünde içe alınmış, ölçeklemeye uygun Pixel art üzerinde Alpha veya arka plan ayırma ölçüyü korursa yeni sonuç doğrudan Integer Scale girdisi olur.

Eşik önizlemesinin \`changedPixels\` sayısı, kaydedilmiş sonuçla karşılaştırılan alfa örneklerinden kaynak bit derinliğinde hesaplanır. **Apply** bu sayıyı kullanır. Görüntüleme için hesaplanan 8 bit sayımlar onaylama kararından ayrıdır.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Şövalyenin ince kılıç ucu eşik artırıldığında kaybolur, azaltıldığında eşik öncesi kaynaktan geri gelir; önizleme kaydedilecek PNG ile aynı ölçüde ve aynı piksellerle gösterilir ve ikinci AI işi oluşmaz.
- Kılıç ucunu koruyan düzeltme onaylandığında aynı şövalye Asset’ine yeni Revision eklenir ve önceki Revision yeniden açılabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Chroma-key ve eşik dönüşümü yerel ve çevrimdışıdır. İki zeminli VFX kontrolü MVP 2’de genişler.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Remove the Background](tickets/01-remove-the-background.md)
- [02 — Adjust the Alpha Threshold from the Preserved Source](tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md)
- [03 — Decide the Background Removal Method](tickets/03-decide-the-background-removal-method.md)
