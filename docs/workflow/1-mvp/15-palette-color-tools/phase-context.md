# Palet ve Renk Araçları

Kullanıcı renkleri palete eşitler veya tonları seçerek çevrimdışı bir renk varyantı hazırlar. Aynı tonu kullanan tüm pikselleri önizlerken eşleme dışındaki renkler ve saydamlık korunur.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

## Alt Fazlar

### Palete Eşitleme

Kullanıcı seçili palete geçiş sonucunu önizler; işlem Source'u değiştirmeden aday üzerinde uygulanır.

Görselin renkleri seçili palete eşitlenir.

### Yerel Renk Varyantı

Kırmızı iksirin üç tonu hedef mavi tonlara bağlanır; aynı tonu kullanan tıpa seçimi de görünür ve kullanıcı eşlemeyi değiştirebilir.

Eşleşen bütün pikseller önizlenir, diğer renk ve saydamlık korunarak bağımsız varyant adayı hazırlanır.

## Tamamlanma Ölçütleri

- Kırmızı iksirin üç rengi mavi tonlara eşlenir; aynı renkli tıpa pikselleri önizlemeye dahil olur, eşlemeyen renkler ve saydamlık PNG'de değişmez. Eski iksir korunur, yeni ayrı varlık için aday hazırdır.
- Mavi iksir adayı onaylandığında kırmızı iksirden türetilmiş ayrı bir Asset oluşur. Kırmızı iksirin onaylı Revision’ı korunur.

## Kapsam Sınırları

- Bu deterministik renk eşlemesi yerel çalışır; AI ile reskin, palet kilidi kuralı ve bağımsız asset onayı kendi özelliklerindedir.
