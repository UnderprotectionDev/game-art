# 07 — Single PNG Import

## Problem Statement

Harici çizimin konumu değiştiğinde projedeki çalışma kaybolabilir.

## Solution

Kullanıcı harici bir PNG'yi yerel düzenleme için projeye alır; özgün dosyaya dokunulmaz ve içe alınan kaynak dış dosya taşınsa da projede kalır.

## User Stories

1. Oyun geliştiricisi olarak tek PNG’yi projeye almak istiyorum. Böylece çevrimdışı düzenleyebilirim.
2. Oyun geliştiricisi olarak dış dosyayı taşıdıktan sonra projeyi açmak istiyorum. Böylece korunan kopyadan devam edebilirim.

## Implementation Decisions

Projedeki kopya düzenleme kaynağıdır. Dışarıdaki özgün PNG kendi konumunda kalır.

Paper 01.3 ile native dosya seçimi yalnız önizleme başlatır. Önizlemede gerçek decode ölçüsü, dosya boyutu, kaynak yolu ve görsel gösterilir; yalnız **Import and edit** onayıyla korunan Source ve Candidate oluşturulur. Onay, incelenen dosya içeriğinin hash'ine ve aktif Project'e bağlıdır. Değişen dosya yeni önizleme/onay gerektirir; iptalde kayıt oluşmaz, kopyalama hatası güvenli biçimde aynı seçimle tekrar denenebilir. Seçilen mod, kaynak ölçüden farklı sprite ölçüsü ve dosya adı içe alma kaydında saklanır; proje yeniden açılınca aynı ad, ölçü ve onay koşulu görünür. Bu alanlar isteğe bağlıdır, eski kayıtlar geçerli kalır. Sprite ölçüsü kaynak ölçüsünü değiştirmez ve ancak gerçek düzenleme uygulandığında ayrı sonuç/yerel tarif oluşur. Mevcut pixel-grid ölçü sözleşmesi ve henüz tamamlanmamış HD boyutlandırma (20.01) korunur.

Pixel art için **Sprite size** seçenekleri 16, 32, 64, 128, **Custom** ve **Source size**'dır. Kaynaktan küçük olmayan hazır ölçüler gösterilmez. Sayı uzun kenardır, kısa kenar kaynağın oranını korur. PNG, daha küçük bir çizimin tam katı büyütülmüş haliyse çizimin kendi ölçüsü seçili gelir ve ekran bunu söyler (ör. **This art is 32×32, enlarged 16×.**). Değilse uzun kenarı 128 px'i aşan görselde 64, diğerlerinde kaynak ölçüsü seçili gelir. Kaynaktan farklı ölçü seçildiyse sonuç Grid ile bu ölçüde hazırlanmadan onaylanamaz; kaynak ölçüsü seçildiyse ek adım yoktur.

`assets.inspectImport`, güvenilir grid her iki eksende PNG'yi tam hücrelere bölüyorsa ve hücre sayısı kenar başına 1–128 ise `spriteSize` önerisini döndürür. Örneğin 16× büyütülmüş 512×512 bir sprite için öneri 32×32'dir. Öneri önizleme için açılan PNG piksellerinden hesaplanır.

Önizleme ve içe aktarma, dosya veya decode sınırını aşan PNG'ye `PNG_TOO_LARGE`, bütün piksellerinin alfası sıfır olan PNG'ye `PNG_NO_VISIBLE_PIXELS` döndürür. Decode sınırı kenar başına 16.384 px ve açılmış PNG pikselleri için 128 MiB'dir. Rust, Grid'in 16.777.216 kaynak piksel sınırını önizlemede \`pixelArtEligible\` olarak bildirir. Sınır aşılırsa **Pixel art** kapalıdır ve **HD** seçili gelir. Aynı sınırı aşan yeni bir Pixel art onayı \`PIXEL_ART_SOURCE_TOO_LARGE\` döndürür. Önceden kaydedilmiş Source ve sonuçlar açılmaya devam eder.

Aynı içerik (SHA-256) projeye daha önce alındıysa onaydan önce **Already in this project** gösterilir. Ana eylem açacağı şeyin adını yazar (ör. **Open C-1234 · 64×64**) ve yeni kayıt oluşturmaz: içe almadan yapılan en yeni onaysız sonuç editor'da, iş onayla bittiyse Asset kendi detayında, hiç sonuç yoksa içe almanın kendisi editor'da açılır. Onay, aynı içe almanın diğer denemelerini kapatır; yalnız onaylanan görselden devam eden sonuç Asset'ten yeni sayılır. **Import again** ayrı bir kopya için ayarlara geçer.

Kaldırılan içe alma kaydının Action ID’si, dosyalar çöp kutusundayken aynı sonuca ayrılmış kalır. Uygulama yeniden açıldıktan sonra da bu kimlikle gelen tekrar isteği `ACTION_CONFLICT` döndürür. Undo özgün Source ve Candidate kimliklerini ve dosya baytlarını geri getirir.

İçe alma ekranı odağı ana eylemde başlatır; **Cancel** veya Escape ekranı kapatır ve odağı ekranı açan **Import PNG** düğmesine geri verir. Kayıt sürerken Escape bir şey yapmaz. Hata plakası, hata kodunun kendi mesajını gösterir. Uzun dosya adında görsel küçülür; ayarlar durum çubuğunun altına girmez.

## Testing Decisions

Kaynak PNG taşındıktan sonra proje çevrimdışı açılır ve iç kopya düzenlenir.

- Harici PNG çevrimdışı projeye alınır; kaynak dosya değişmez ve taşındıktan sonra proje yeniden açıldığında iç kopya düzenlenebilir.

- 64 ölçüsüyle içe alınan görsel uygulama yeniden başlatıldıktan sonra adını, ölçüsünü ve onay koşulunu korur.
- Aynı PNG ikinci kez seçildiğinde o PNG'den yapılan en yeni sonuç veya Asset açılabilir; proje klasörüne kopya eklenmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` ve `storage/project_files` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Tekil PNG içe aktarmadır; ek arşiv tarama veya dosya ağacı kopyalama bu aşamada yoktur.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — Single PNG Import](tickets/01-single-png-import.md)
