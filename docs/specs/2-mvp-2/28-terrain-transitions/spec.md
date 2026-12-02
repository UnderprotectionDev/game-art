# 28 — Connected Terrain Transitions

## Problem Statement

Kaynak tile değiştiğinde hangi geçiş atlasının yenilenmesi gerektiğini bilmem gerekiyor.

## Solution

Ayrı Terrain Transition atlasları ortak taban tile kimliğiyle uyumlu hazırlanır; aynı yoldaki kaynak değişiminde yalnız bağlı atlas eski görünür ve yeniden hazırlama kullanıcı tarafından başlatılır.

## User Stories

1. Oyun geliştiricisi olarak uyumlu geçiş atlasları hazırlamak istiyorum. Böylece komşu arazileri birleştirebilirim.
2. Oyun geliştiricisi olarak eski atlası görmek istiyorum. Böylece yalnız etkilenen geçişi yenileyebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 2. teslim diliminin ürün yolculuğuna katkı verir.

### Build Connected Terrain Transitions

Çim–toprak ve taş–kar örneklerinde ayrı atlaslar, ortak taban tile kimliği ve kenar ilişkileriyle hazırlanır.

Ayrı geçiş setleri ortak taban tile ile uyumlu birleşir.

### Flag Atlases with Changed Sources

Çim PNG'si aynı dosya yolunda değiştiğinde katalog yalnız etkilenmiş atlası eski gösterir; kullanıcı yeniden hazırlayıp dikiş kontrolünü başlatır.

Aynı yolda değişen tile'dan sonra yalnız bağlı atlas eski görünür ve yeniden hazırlamayı kullanıcı başlatır.

### Uygulama kuralları

İki gerçek kaynak için yerel köşe tabanlı terrain geçişi hazırlanır: 4 köşenin 16 bit durumu ve iki merkez seçeneği ile 32 tile örnek profili. Kenarda sıfırlanan merkez ağırlığı ve aynı köşe/kenar örnekleri ortak kenar eşitliğini sağlar. Genel biome/tile biçimleri ayrı değerlendirilir; 32 tile bütün haritaların zorunlu sayısı değildir. Uyumlu yatay/dikey tile çiftleri RGBA karşılaştırılır; gerçek Godot TileSet terrain connect fırçasıyla geçiş doğrulanır. Kaynak değişince etkilenen atlas işaretlenir ve kullanıcı yeniden teslim eder; atlas kimlikleri ve diğer map hücreleri korunur. Boş zemin ve başka biome ayrı profil.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Çim–toprak ve taş–kar atlasları hazırlanır; aynı yoldaki çim değiştirilip proje açıldığında yalnız çim–toprak eski görünür. Kullanıcı güncel atlası üretip dikişi önizler.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `tilesets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: Aynı yoldaki tile değiştirilip proje açıldığında yalnız ilgili atlasın eskidiği ve yeniden hazırlanan geçişin uyumu incelenir. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Otomatik yeniden üretim varsayılmaz. Ortak taban kimliği ve bağımlılık güncelliği arazi geçişlerine özgüdür; gerçek harita boyama motor teslimindeki görevdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/28-terrain-transitions/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Build Connected Terrain Transitions](tickets/01-build-connected-terrain-transitions.md)
- [02 — Flag Atlases with Changed Sources](tickets/02-flag-atlases-with-changed-sources.md)
