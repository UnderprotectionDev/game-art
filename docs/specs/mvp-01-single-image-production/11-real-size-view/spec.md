# 11 — Actual Size (1:1) View

## Problem Statement

Yakınlaştırılmış önizlemeden gerçek dosya ölçüsünü anlamak zor.

## Solution

Uygulama görselin piksel ölçüsünü okur ve bir görsel pikselini bir çizim yüzeyi pikseliyle gösterir; teslim PNG'leri gerçek ölçüleriyle yeniden açılır.

## User Stories

1. Oyun geliştiricisi olarak düzenlerken 1:1’e dönmek istiyorum. Böylece gerçek piksel ayrıntısını görebilirim.
2. Oyun geliştiricisi olarak teslim PNG’sini yeniden açmak istiyorum. Böylece dosyadan okunan ölçüyü doğrulayabilirim.

## Implementation Decisions

### View at 1:1 While Editing

Kullanıcı yakınlaştırma yaparken gerçek dosya ölçüsünü görebilir ve bir görsel pikseline karşılık bir çizim yüzeyi pikseline dönebilir.

Kullanıcı yakınlaştırıp 1:1'e döner ve okunan ölçüyü görür.

Yakınlaştırılan görsel tuval içinde kaydırılır ve yakınlaştırma görünen noktayı korur. Araç veya karşılaştırma modu değişince aynı bölge görünür.

True size bölümündeki **Image background** seçimi ana tuvalin zeminini de değiştirir. Seçim yalnız görünümü etkiler, PNG'yi değiştirmez.

True size, sprite'ı her araçta tam 1× ve en uzun kenarı 64 piksele kadar, pencere yüksekliği yeterliyse, ayrıca 2× çizer. Çerçeve görselle büyür; görsel çerçeveye sığdırılmak için küçültülmez.

### Reopen an Exported PNG at Its Actual Size

Son PNG tekrar decode edilerek dosyadaki gerçek ölçü okunur; yalnız arayüzde seçilen hedef değerin gösterilmesi yeterli değildir.

Kabul örnekleri olarak kullanılan 32×32 ve 64×64 PNG dosyaları yeniden açılır ve gerçek ölçüleri gösterilir. Uygulamanın ürettiği iki teslim dosyasıyla aynı kontrol PNG dışa aktarımı sırasında tekrarlanır.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Yakınlaştırmadan 1:1'e dönen kullanıcı gerçek kaynak ve hedef ölçülerini ayırt eder; 32×32 ve 64×64 PNG'ler yeniden açıldığında ölçüler doğru okunur. Retina ve ekran değişimi fiziksel cihazda sınanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` ve `exports` (PNG ölçü okuma) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fiziksel Retina ve farklı ölçekli ekranlarda 1:1 çizim. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- 1:1 görünüm büyütülmüş sanatsal önizleme ile aynı değildir. Kullanıcı etkileşimi ve navigasyon tasarımı henüz kararlaştırılmamıştır.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — View at 1:1 While Editing](tickets/01-view-at-1-1-while-editing.md)
- [02 — Reopen an Exported PNG at Its Actual Size](tickets/02-reopen-an-exported-png-at-its-actual-size.md)
