# 54 — Layer Separation

## Problem Statement

Tek görseldeki ağaç, dağ ve gökyüzünü bağımsız kullanmam gerekiyor.

## Solution

Görsel bileşenleri ayrı katmanlara ayrılır; yerel ayırma algoritmasının doğruluğu örneklerde doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak görseli katmanlara ayırmak istiyorum. Böylece bileşenleri tek tek kullanabilirim.
2. Oyun geliştiricisi olarak katmanları incelemek istiyorum. Böylece yerel ayırmanın doğruluğunu değerlendirebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Yerel ayırma algoritması örnek görüntü üzerinde değerlendirilir. Sonraki teslimler ayrı erişilebilen katmanları kullanır.

### Evaluate Layer Separation Methods

Öncelik baştan ayrı parça üretmek veya marker/core-guided görünür sahiplik ve düzenlenebilir sınırdır. 54.02 özellikle ağaç/dağ/gökyüzü örneklerinde yöntem ve hatalı sınırları doğrular; 54.01 bu kabul kaydına bağlıdır.

### Uygulama kuralları

Yeni asset mümkünse baştan ayrı parça atlası/katman olarak üretilir; her kaynak PNG, rolü ve konumu korunur. Düz görselde görünür alpha bileşeni ve semantik rol önerilerinden işaretli çekirdekler çıkar; renk farkı, mesafe ve bağlı komşuluğu dikkate alan marker tabanlı en kısa yol ile belirsiz sınır paylaştırılır. Onaylı çekirdekler sabit tutulur. Kullanıcı label fırçası/maske ile sınırı düzeltebilir. Eşik/temizleme ancak açık profil ve önizleme ile uygulanır; korunan görünür her RGBA pikseli tek katmana atanır ve aynı koordinatta birebir yeniden birleştirilir. Atılan düşük alfa/noise sayısı raporlanır, özgün Source korunur. Örtülü orijinal pikseller geri getirilemez, doldurma gerekiyorsa yeni tahmini aday ayrı onaylanır. Parallax/PSD downstream tüketici, otomatik kusursuz katman garantisi yok.

## Testing Decisions

Ağaç, dağ ve gökyüzü içeren örneğin her katmanını tek başına açıp sonucu incele.

- Örnek görsel ağaç, dağ ve gökyüzü gibi ayrı kullanılabilir katmanlara ayrılır ve kullanıcı her katmanın doğruluğunu inceleyebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Algoritma ve doğruluk deneyle belirlenir; katmanlı çizim editörü değildir. Parallax ve PSD bu çıktıyı kullanan ayrı yeteneklerdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/54-layer-separation/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Layer Separation](tickets/01-layer-separation.md)
- [02 — Evaluate Layer Separation Methods](tickets/02-evaluate-layer-separation-methods.md)
