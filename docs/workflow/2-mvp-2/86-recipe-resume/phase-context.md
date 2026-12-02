# Reçeteye Devam Etme

Yeniden açılışta yalnız geçerli ara çıktılar kullanılır, değişen veya kayıp girdilerin etkilediği adımlar yeniden çalışır. Geçerli karelerden paketlemeye devam ederken yeni AI işi açılmaz. Önceki teslimler korunur; ayrı istekler arası genel tekrar önleme kapsam dışıdır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Uygulama kuralları

Tamamlanmış adımın kaydedilmiş artifact SHA’sı, girdileri ve işleme sürümü eşleştiğinde aynı artifact tekrar kullanılır, AI çağrısı yok. Belirsiz turn veya bozuk/eksik artifact açık durum ve kullanıcı kararı ister; sessizce yeniden üretilmez. Yeni varyant yeni Generation Job, yerel tarif tekrarı ayrı işlem.

## Tamamlanma Ölçütleri

- Goblin kareleri hazırken paketleme hatası oluşturulur; yeniden açılışta sadece paketleme çalışıp ayrı goblin_attack.png teslimi oluşur. Değişen referans, palet veya eksik ara dosya etkilediği adımları geçersiz kılar.

## Kapsam Sınırları

- Aynı Recipe Run içindeki geçerli çıktı kullanımıdır; istekler arası genel tekilleştirme, otomatik yeni varyant veya eski teslim üzerine yazma yoktur.
