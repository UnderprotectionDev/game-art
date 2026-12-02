# Tileset ve Seamless Doku

Kullanıcı platformer tileset’i veya seamless doku üretir; tekrar eden yerleşimde dikişleri önizler ve yerel işleme fizibilitesi örneklerle doğrulanır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 2. teslim diliminin ürün yolculuğuna katkı verir.

## Alt Fazlar

### Tileset ve Seamless Doku Üretimi

Platformer örneği gibi seçilen çevre için tekrar kullanılabilir tile parçaları oluşturulur. Yerel işleme fizibilitesi örnek görüntüyle sınanır.

Tekrar kullanılabilir tile parçaları ve seamless doku üretilir.

### Dikiş Önizlemesi

Bir tile veya dokunun birden çok tekrarını yan yana incelemek, dikiş ve uyumsuz komşu kenar sorunlarını görmeyi sağlar.

Tile'lar döşenmiş hâlde dikiş kusurları için önizlenir.

## Uygulama kuralları

AI ile doku kaynağı üretilir; yerelde tile hedef ölçüsü korunur, karşı kenarları kontrollü blend ile eşitleyen seamless profil ve harita tekrarı önizlemesi uygulanır. Görsel kopukluk, kenar RGBA farkı ve tekrar deseni kontrol edilir; dikiş uyumu estetiği garanti etmez. Boş alan/biome türleri farklı fixture ile doğrulanır.

## Tamamlanma Ölçütleri

- Platformer tile'ları tekrar eden görünümde döşenir; kenar dikişi yerel önizlemede fark edilir ve giderilmiş sonuç değerlendirilebilir.

## Kapsam Sınırları

- Harita editörü veya AI harita üretimi değil, yeniden kullanılabilir tile ve doku hazırlığıdır. Yerel algoritma doğrulanır; belirli bir Wang veya blob tekniği taahhüt edilmez.
