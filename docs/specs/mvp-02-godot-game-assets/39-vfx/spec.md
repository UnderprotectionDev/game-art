# 39 — VFX and Translucent Effects

## Problem Statement

Bir büyünün açık zeminde temiz görünen dış halkası koyu zeminde renk saçağı bırakabilir.

## Solution

Efekt parçalarından büyü efektleri üretilir; renk saçağı ve kademeli saydamlık iki proje zemini üzerinde ayarlanıp tek şeffaf sheet olarak teslim edilir.

## User Stories

1. Oyun geliştiricisi olarak büyü efekti üretmek istiyorum. Böylece oyunumda kullanacağım parçayı hazırlayabilirim.
2. Oyun geliştiricisi olarak efekt parçalarını tekrar seçmek istiyorum. Böylece yeni büyü bileşimleri kurabilirim.
3. Oyun geliştiricisi olarak iki zeminde saydamlığı görmek istiyorum. Böylece tek şeffaf sheet’i güvenle teslim edebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

UI kit, 9-slice, durum teslimi ve VFX akışları [39.04 paketli MVP 2 kabulü](tickets/04-verify-ui-and-vfx-delivery.md) ile tamamlanır. Başarılı kabulden sonra [MVP 3](../../../prd/mvp-03-art-production-and-editing.md) başlar.

### Generate VFX Clips

Büyü veya görsel efekt tarifiyle yeni efekt adayları üretilir ve görünür kareleri incelenir.

Büyü gibi görsel efekt klipleri üretilir.

### Reuse VFX Components

Daha önce projede saklanan bitmap efekt parçaları yeni efektin üretim girdisi olarak seçilip birlikte kullanılabilir.

Projeye ait efekt parçalarından yeni efektler oluşturulur.

### Check Color Fringing and Transparency on Two Backgrounds

Aynı kare iki farklı oyun arka planında görünür; chroma bulaşması yerel olarak azaltılırken halkanın kendi renginin ve dereceli saydamlığının korunması sınanır.

Aynı sheet kar ve mağara zemininde renk saçağı olmadan, halkanın içinden zemin seçilerek oynar.

### Uygulama kuralları

Gerçek AI VFX sheet ve yerel ölçek/opaklık varyantı birbirinden ayrı kayıtlanır. Kısmi alfa korunur; tek nesne binary-alpha, palet veya büyük bileşen temizliği kendiliğinden uygulanmaz. Arka plan matte kalıntısı, semitransparent glow ve kopuk parıltı iki farklı oyun zemini üstünde incelenir; gerçek Godot oynatmada alfa ve kare süreleri doğrulanır.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Kaydedilmiş parçalardan büyü efekti oluşturulur; chroma rengine yakın dış halka iki arka planda kontrol edilip kenar rengi temizlenir. Tek şeffaf sheet kar ve mağarada halkanın rengini ve kademeli saydamlığı korur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `vfx` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı; Faz 10’un RGBA fixture’ları.

## Out of Scope

- Yerel alpha kontrolü korunmuş kaynağı kullanır; fiziksel particle simülasyonu veya video üretimi değildir.

- 4. dilimin bütünleşik kabulü 39.04 ticket’ında aynı proje üzerinden yürütülür.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [Product Requirements](../../../prd/mvp-02-godot-game-assets.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Generate VFX Clips](tickets/01-generate-vfx-clips.md)
- [02 — Reuse VFX Components](tickets/02-reuse-vfx-components.md)
- [03 — Check Color Fringing and Transparency on Two Backgrounds](tickets/03-check-color-fringing-and-transparency-on-two-backgrounds.md)
- [04 — Verify UI and VFX Delivery](tickets/04-verify-ui-and-vfx-delivery.md)
