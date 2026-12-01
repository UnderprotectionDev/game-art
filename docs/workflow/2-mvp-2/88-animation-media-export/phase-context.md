# Animasyonu Medya Olarak Dışa Aktarma

Kullanıcı animasyonu GIF, WebP veya video olarak dışa aktarır ve döngüyü teslim dosyasında oynatır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Videodan sprite sheet hazırlarken kullanılan FFmpeg ve ffprobe alt süreçleri, burada medya çıktısını yazmak ve süreleri denetlemek için kullanılır. Dışa aktarımı Rust çekirdeği yönetir.

## Tamamlanma Ölçütleri

- Onaylı örnek Animation Clip GIF, WebP ve video olarak alınır; teslim edilen dosyayla döngü ve görünür kare sırası karşılaştırılır.

## Kapsam Sınırları

- Mevcut hareketin medya formatına dönüşümüdür; yeniden AI video üretimi, Lottie ya da PNG kare dizisi bu fazda değildir.
