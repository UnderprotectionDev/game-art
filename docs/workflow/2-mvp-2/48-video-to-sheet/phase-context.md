# Videodan Sprite Sheet

Kullanıcının kendi çektiği video animasyon karelerine ve sprite sheet'e dönüştürülür.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kaynak videonun kareleri FFmpeg ile çözülür. Süre ve kare bilgisi ffprobe ile okunur. İki araç yönetilen alt süreçler olarak bu ilk video dönüşümünde sınanır.

## Tamamlanma Ölçütleri

- Kullanıcının videosundan kareler çıkarılıp seçili sırada tek sheet hazırlanır; kullanıcı sonucu görsel olarak kontrol eder.

## Kapsam Sınırları

- Video üretimi veya videodan özel hareket aktarımı değildir, kaynak medya dönüşümüdür.
