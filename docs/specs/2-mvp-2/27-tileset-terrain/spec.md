# 27 — Tilesets and Seamless Textures

## Problem Statement

Tek başına iyi görünen bir tile yan yana döşendiğinde dikiş gösterebilir.

## Solution

Kullanıcı platformer tileset’i veya seamless doku üretir; tekrar eden yerleşimde dikişleri önizler ve yerel işleme fizibilitesi örneklerle doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak tekrar kullanılabilir tile üretmek istiyorum. Böylece platformer zeminini hazırlayabilirim.
2. Oyun geliştiricisi olarak döşenmiş görünümü incelemek istiyorum. Böylece kenar uyumsuzluğunu görebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 2. teslim diliminin ürün yolculuğuna katkı verir.

### Generate Tilesets and Seamless Textures

Platformer örneği gibi seçilen çevre için tekrar kullanılabilir tile parçaları oluşturulur. Yerel işleme fizibilitesi örnek görüntüyle sınanır.

Tekrar kullanılabilir tile parçaları ve seamless doku üretilir.

### Preview Tile Seams

Bir tile veya dokunun birden çok tekrarını yan yana incelemek, dikiş ve uyumsuz komşu kenar sorunlarını görmeyi sağlar.

Tile'lar döşenmiş hâlde dikiş kusurları için önizlenir.

### Evaluate Tileset and Terrain Transition Algorithms

Öncelik yerel karşı kenar uyumu ve köşe durumlu geçiştir. 27.03 dikiş ve biome profillerini ürün örneklerinde doğrular; 27.01 ve 28.01 bu kabul kaydına bağlıdır.

### Uygulama kuralları

AI ile doku kaynağı üretilir; yerelde tile hedef ölçüsü korunur, karşı kenarları kontrollü blend ile eşitleyen seamless profil ve harita tekrarı önizlemesi uygulanır. Görsel kopukluk, kenar RGBA farkı ve tekrar deseni kontrol edilir; dikiş uyumu estetiği garanti etmez. Boş alan/biome türleri farklı fixture ile doğrulanır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Platformer tile'ları tekrar eden görünümde döşenir; kenar dikişi yerel önizlemede fark edilir ve giderilmiş sonuç değerlendirilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `tilesets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Harita editörü veya AI harita üretimi değil, yeniden kullanılabilir tile ve doku hazırlığıdır. Yerel algoritma doğrulanır; belirli bir Wang veya blob tekniği taahhüt edilmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/27-tileset-terrain/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Generate Tilesets and Seamless Textures](tickets/01-generate-tilesets-and-seamless-textures.md)
- [02 — Preview Tile Seams](tickets/02-preview-tile-seams.md)
- [03 — Evaluate Tileset and Terrain Transition Algorithms](tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md)
