# Godot 4 Animasyon Teslimi

PNG, atlas ve SpriteFrames ile walk klibi Godot 4’te elle kurulmadan oynar; gizli kareler dışarıda kalır, yürüyüş karelerinin göreli süreleri ve ayak hizası önizlemeyle eşleşir. Desteklenecek Godot alt sürümü deneyle seçilir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

## Tamamlanma Ölçütleri

- Godot 4'te walk klibi SpriteFrames ve atlasla elle tekrar kurmadan oynar; gizli kare yoktur, basış süresi komşunun iki katıdır ve ayak çizgisi uygulamayla eşleşir. Kırpılmış karelerin kenar payı gerçek import ile denenir.

## Kapsam Sınırları

- Çarpışma gövdesi Godot'da kullanıcı tarafından ayarlanır; collider üretimi veya ek motorlar bu fazda yoktur.
