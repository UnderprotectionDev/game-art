# 26 — Godot 4 Animation Delivery

## Problem Statement

Oyunda yürüyüşü elle kurmak kare sırası ve süre hatalarına yol açabiliyor.

## Solution

PNG, atlas ve SpriteFrames ile walk klibi Godot 4’te elle kurulmadan oynar; gizli kareler dışarıda kalır, yürüyüş karelerinin göreli süreleri ve ayak hizası önizlemeyle eşleşir. Hedef Godot sürümü 25.01 uyumluluk kararına göre doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak SpriteFrames ile yürüyüşü açmak istiyorum. Böylece klibi Godot’ta doğrudan oynatabilirim.
2. Oyun geliştiricisi olarak ayak hizası ve basış süresini karşılaştırmak istiyorum. Böylece önizlemeyle teslimin eşleştiğini bilebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

Atlas ve SpriteFrames aynı walk klibinin karelerini, sürelerini ve ayak hizasını taşır. 26.01 gerçek import testinde 25.01 uyumluluk matrisindeki hedefi ve SpriteFrames desteğini kaydeder. Parallax2D özellik sınırı ilgili teslimde ayrıca doğrulanır.

### Uygulama kuralları

Godot 4 SpriteFrames + AtlasTexture ile onaylı atlas hücresi, ad, göreli kare süresi ve pivot/offset teslim edilir. Pixel art için nearest filtre. İlk teslim tek walk klibidir; çok yönlü adlandırma ve yön bazında tekrar teslim 33 kapsamında uygulanır. Gerçek motor save/load/playback ile doğrulanır; 25.01’deki hedef uyumluluk matrisi kapsamında gerçek test sürümü ve sonuç kaydedilir.

## Testing Decisions

Teslimi Godot 4’te oynatıp basış süresini, ayak çizgisini ve kırpılmış kare kenarlarını incele.

- Godot 4'te walk klibi SpriteFrames ve atlasla elle tekrar kurmadan oynar; gizli kare yoktur, basış süresi komşunun iki katıdır ve ayak çizgisi uygulamayla eşleşir. Kırpılmış karelerin kenar payı gerçek import ile denenir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` ve `animations` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları; Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Çarpışma gövdesi Godot'da kullanıcı tarafından ayarlanır; collider üretimi veya ek motorlar bu fazda yoktur.

- 1. dilimin bütünleşik kabulü 26.02 ticket’ında aynı proje üzerinden yürütülür.

## Further Notes

- [Phase Context](../../../workflow/2-mvp-2/26-godot-clip/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Godot 4 Animation Delivery](tickets/01-godot-4-animation-delivery.md)
- [02 — Verify the Animation Delivery Slice](tickets/02-verify-the-animation-delivery-slice.md)
