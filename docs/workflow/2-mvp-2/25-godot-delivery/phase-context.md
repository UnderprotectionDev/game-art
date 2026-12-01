# Godot 4 Projesine Teslim ve Yeniden Teslim

Godot proje kökü bir kez seçilir, onaylı çıktılar sabit teslim klasörüne gider ve geçici dosyalar içe aktarmaya girmez. Kullanıcının yeniden teslimi aynı res:// yolunu ve mevcut sahne bağlantılarını korur.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

## Alt Fazlar

### Godot Köküne Sabit Teslim

Godot proje kökü bir kez seçilir, yalnız teslimler sabit klasörde motor tarafından içe alınır. Aday ve geçici dosyalar import listesinde görünmez.

Teslimler seçilen projede sabit klasöre yazılır; aday ve geçici dosyalar içe aktarmaya girmez.

### Aynı Yola Yeniden Teslim

Kullanıcı yeniden teslimi açıkça başlatır; aynı res:// yolunda güncel PNG yazılarak editörün mevcut import ayarları ve sahne bağlantıları korunur.

Yeniden teslim aynı `res://` yolunu kullanır ve mevcut sahne bağlantıları korunur.

## Tamamlanma Ölçütleri

- Gerçek Godot 4 editörü açıkken onaylı PNG sabit klasöre yazılır, aynı yolda yeniden teslimde otomatik içe aktarım gerçekleşir; .import ayarları ve sahne bağlantıları korunur, adaylar görünmez.

## Kapsam Sınırları

- İlk motor Godot 4'tür, eklenti gerekmez. Godot alt sürümü, geçici klasörleri dışlama ve proje klasörünün kök dışında olması deneyle doğrulanır.
