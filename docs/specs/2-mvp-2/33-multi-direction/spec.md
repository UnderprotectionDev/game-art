# 33 — Multidirectional Animation

## Problem Statement

Tek bir hatalı yönü düzeltirken diğer yürüyüşleri korumam gerekiyor.

## Solution

Aynı kamera açısından dört veya sekiz yön için klipler üretilir ve ayrı değerlendirilir; yalnız reddedilen yön yenilenir. Godot tesliminde diğer onaylı yönler korunur.

## User Stories

1. Oyun geliştiricisi olarak yürüyüşü yön bazında onaylamak istiyorum. Böylece yanlış açıdaki klibi ayırabilirim.
2. Oyun geliştiricisi olarak yön adlarıyla teslim etmek istiyorum. Böylece Godot’ta yalnız değişen yürüyüşü güncelleyebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

### Approve Walk Clips by Direction

Aynı kamera açısından sekiz klip değerlendirilir; yanlış yandan gelen kuzeybatı adayı reddedildiğinde yalnız o yön için yeniden üretim istenir.

Reddedilen tek yön yeniden üretilirken diğer onaylı yönler korunur.

### Deliver Direction-Named Clips in SpriteFrames

Teslim edilen SpriteFrames tek dosyada yön adlarını taşır; kullanıcı bir yönü tekrar teslim ettiğinde diğer yedi klibin kayıtları ve görselleri değişmez.

Sekiz yön tek SpriteFrames'te `walk_n` … `walk_nw` adlarıyla gelir; yeniden teslim yalnız değişen yönü günceller.

### Uygulama kuralları

Dört/sekiz yönün ayrı görüntü ve klip kimliği, referansı, ölçüsü, paleti ve hizası kayıtlıdır. 64×64 sekiz yönlü yürüyüş/zıplama doğrulama örneğinde her yön için 3 kaynak hareket fazı ve varsa onaylı neutral tekrarından oynatma sırası hazırlanır; tüm klipler için sabit üç faz sınırı yoktur. Root offset ve ortak canvas korunur, tekrarlanan kare yeni AI çizimi sayılmaz. Hatalı yüz/ekipman/yön kullanıcı incelemesine gider; sadece reddedilen yön yenilenir. Godot’ta yön adları, hücre ve süreler korunur.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Kuzeybatı yürüyüşü yanlış kamera açısıyla geldiğinde yalnız o yön yenilenir. Godot'da aynı SpriteFrames içinde sekiz yön adı korunur; yeniden teslim yalnız walk_nw klibini değiştirir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `characters`, `animations` ve `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı; Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Kamera açısı, bakış yönü ve eldeki eşya tutarlılığı kullanıcı tarafından değerlendirilir; motion transfer veya iskelet yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/33-multi-direction/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Approve Walk Clips by Direction](tickets/01-approve-walk-clips-by-direction.md)
- [02 — Deliver Direction-Named Clips in SpriteFrames](tickets/02-deliver-direction-named-clips-in-spriteframes.md)
