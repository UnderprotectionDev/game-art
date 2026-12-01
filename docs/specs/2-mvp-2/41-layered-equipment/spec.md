# 41 — Accessory and Clothing Layers

## Problem Statement

Pelerin karakterle birlikte hareket ederken omuzdan kayabilir veya öndeki kolu örtebilir.

## Solution

Karaktere hizalı, gövdeden ayrı kullanılabilir giysi ve aksesuar katmanları oluşturulur; yerel işleme fizibilitesi doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak ekipmanı gövdeye hizalamak istiyorum. Böylece giysiyi ayrı kullanabilirim.
2. Oyun geliştiricisi olarak pelerini yürüyüşte açıp kapatmak istiyorum. Böylece gövdeyi yeniden üretmeden sonucu görebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Align an Equipment Layer

Aynı karakter gövdesiyle eşleşen ayrı erişilebilir giysi/ekipman görseli oluşturulur; ayrı üretilen katmanın gövdeye hizası yerel örnekle sınanır.

Pelerin katmanı karakterin üzerinde hizalı olarak üretilir.

### Create an Animated Equipment Sheet

Yürüyüş sırasında ayrı katman aynı hücre düzeniyle oynatılır; pelerinin açılıp kapanması gövde klibinin dönüşümü ya da yeniden üretimini gerektirmez.

Pelerin sheet’i gövdeyi yeniden üretmeden aynı hücre düzeninde açılıp kapanır, omuz hizasını ve öndeki kolu korur.

### Evaluate the Equipment Layer Method

Giysi ve ekipman katmanları için yerel algoritma açık karardır. 41.03 bunu karara bağlar; 41.01 bu karara bağlıdır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Gövde ve ayrı pelerin sheet'i birlikte hareket eder; pelerin her karede omza oturur, kol öne geçince örtülmez ve açılıp kapatıldığında gövde yeniden üretilmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `characters` ve `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı; Faz 10’un RGBA fixture’ları.

## Out of Scope

- Katman üretimi yerel işleme fizibilitesiyle doğrulanır; iskelet/kumaş simülasyonu veya tam çizim editörü vaat edilmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/41-layered-equipment/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Align an Equipment Layer](tickets/01-align-an-equipment-layer.md)
- [02 — Create an Animated Equipment Sheet](tickets/02-create-an-animated-equipment-sheet.md)
- [03 — Evaluate the Equipment Layer Method](tickets/03-evaluate-the-equipment-layer-method.md)
