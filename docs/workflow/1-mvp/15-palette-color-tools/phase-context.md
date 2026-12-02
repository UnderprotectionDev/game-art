# Palet ve Renk Araçları

Kullanıcı renkleri palete eşitler veya tonları seçerek çevrimdışı bir renk varyantı hazırlar. Aynı tonu kullanan tüm pikselleri önizlerken eşleme dışındaki renkler ve saydamlık korunur.

## Alt Fazlar

### Palete Eşitleme

Kullanıcı seçili palete geçiş sonucunu önizler; işlem Source'u değiştirmeden aday üzerinde uygulanır.

Görselin renkleri seçili palete eşitlenir.

### Yerel Renk Varyantı

Kırmızı iksirin üç tonu hedef mavi tonlara bağlanır; aynı tonu kullanan tıpa seçimi de görünür ve kullanıcı eşlemeyi değiştirebilir.

Eşleşen bütün pikseller önizlenir, diğer renk ve saydamlık korunarak bağımsız varyant adayı hazırlanır.

## Uygulama kuralları

Renk eşleme, kullanıcının seçtiği kaynak renklerinden hedef palete uygulanır; seçim maskesi varsa yalnız izinli pikseller etkilenir. Eşleşen renk tıpada da varsa önizlemede görünür; kullanıcı seçim/eşlemeyi düzenler. Basit açık renk eşleme seed gerektirmez ve seed kontrolü göstermez. İsteğe bağlı malzeme varyasyonu ayrı seçimdir; kayıt [Generation Record sözleşmesine](../../../specs/1-mvp/17-library/spec.md#generation-record-sözleşmesi) uyar. Seed seçilirse uint64 aralığı ve TS/JSON sınırında kayıpsız kanonik ondalık metin doğrulanır. Malzeme kimliğiyle birlikte sürümlü hash temelli deterministik palet dönüşümü seçer; işlem sırası sonucu değiştirmez. Aynı kaynak, seçim, parametre ve algoritma sürümüyle decode RGBA birebir; kaydedilmiş orijinal PNG'nin byte-exact tekrarı dosya kullanımıdır. Alfa ve maske dışı RGBA korunur. Farklı seed yeni bir yerel varyant sunabilir; tüm seed’lerin benzersiz olması veya sıfırdan aynı AI çiziminin üretilmesi vaat edilmez. Animasyon boyunca malzeme tutarlılığı MVP 2'de sınanır.

## Tamamlanma Ölçütleri

- Kırmızı iksirin üç rengi mavi tonlara eşlenir; aynı renkli tıpa pikselleri önizlemeye dahil olur, eşlemeyen renkler ve saydamlık PNG'de değişmez. Eski iksir korunur, yeni ayrı varlık için aday hazırdır.
- Mavi iksir adayı onaylandığında kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Kırmızı iksirin onaylı Revision’ı korunur.

## Kapsam Sınırları

- Bu deterministik renk eşlemesi yerel çalışır; AI ile reskin, palet kilidi kuralı ve bağımsız asset onayı kendi özelliklerindedir.
