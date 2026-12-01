# Çok Yönlü Animasyon

Aynı kamera açısından dört veya sekiz yön için klipler üretilir ve ayrı değerlendirilir; yalnız reddedilen yön yenilenir. Godot tesliminde diğer onaylı yönler korunur.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

## Alt Fazlar

### Yön Bazında Onaylı Yürüyüş

Aynı kamera açısından sekiz klip değerlendirilir; yanlış yandan gelen kuzeybatı adayı reddedildiğinde yalnız o yön için yeniden üretim istenir.

Reddedilen tek yön yeniden üretilirken diğer onaylı yönler korunur.

### Yön Adlı SpriteFrames Teslimi

Teslim edilen SpriteFrames tek dosyada yön adlarını taşır; kullanıcı bir yönü tekrar teslim ettiğinde diğer yedi klibin kayıtları ve görselleri değişmez.

Sekiz yön tek SpriteFrames'te `walk_n` … `walk_nw` adlarıyla gelir; yeniden teslim yalnız değişen yönü günceller.

## Tamamlanma Ölçütleri

- Kuzeybatı yürüyüşü yanlış kamera açısıyla geldiğinde yalnız o yön yenilenir. Godot'da aynı SpriteFrames içinde sekiz yön adı korunur; yeniden teslim yalnız walk_nw klibini değiştirir.

## Kapsam Sınırları

- Kamera açısı, bakış yönü ve eldeki eşya tutarlılığı kullanıcı tarafından değerlendirilir; motion transfer veya iskelet yoktur.
