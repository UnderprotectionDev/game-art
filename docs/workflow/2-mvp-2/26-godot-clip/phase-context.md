# Godot 4 Animasyon Teslimi

PNG, atlas ve SpriteFrames ile walk klibi Godot 4’te elle kurulmadan oynar; gizli kareler dışarıda kalır, yürüyüş karelerinin göreli süreleri ve ayak hizası önizlemeyle eşleşir. Hedef Godot sürümü 25.01 uyumluluk kararına göre doğrulanır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

## Uygulama kuralları

Godot 4 SpriteFrames + AtlasTexture ile onaylı atlas hücresi, ad, göreli kare süresi ve pivot/offset teslim edilir. Pixel art için nearest filtre. İlk teslim tek walk klibidir; çok yönlü adlandırma ve yön bazında tekrar teslim 33 kapsamında uygulanır. Gerçek motor save/load/playback ile doğrulanır; 25.01’deki hedef uyumluluk matrisi kapsamında gerçek test sürümü ve sonuç kaydedilir.

## Tamamlanma Ölçütleri

- Godot 4'te walk klibi SpriteFrames ve atlasla elle tekrar kurmadan oynar; gizli kare yoktur, basış süresi komşunun iki katıdır ve ayak çizgisi uygulamayla eşleşir. Kırpılmış karelerin kenar payı gerçek import ile denenir.

## Kapsam Sınırları

- Çarpışma gövdesi Godot'da kullanıcı tarafından ayarlanır; collider üretimi veya ek motorlar bu fazda yoktur.
