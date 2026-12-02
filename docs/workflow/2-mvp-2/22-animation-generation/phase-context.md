# Animasyon Klibi Üretimi

Kullanıcı hazır hareketi seçer veya kendi hareketini tarif ederek onaylı karakterden animasyon kareleri üretir; anahtar kareleri belirler ve tek kareyi yeniden üretir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

İlk MVP 2 diliminde klip üretimi, düzenlenmiş oynatma ve hizalama, sprite sheet ve gerçek Godot 4 oynatma birlikte uçtan uca değerlendirilecektir.

## Alt Fazlar

### Hazır veya Tarifli Hareket

Kullanıcı yürüyüş presetini seçebilir veya özel hareketi metinle anlatabilir; oluşan karelerin düzeni ve hareket tutarlılığı değerlendirilebilir.

Hareket presetinden ya da serbest tariften karakter klibi üretilir.

### Anahtar Kare ve Tek Kare Yeniden Üretimi

Başlangıç, orta veya bitiş gibi anahtar kareler hareket için seçilir; kareye özgü tarifle sadece sorunlu kare yenilenebilir.

Anahtar kareler belirlenir ve klipteki tek bir kare yeniden üretilir.

## Uygulama kuralları

İlk teslimde onaylı karakter referansından tek hareket sheet’i; daha sonra yön referansları mevcutsa bunlar kullanılır. Eşit hücre ve boşluk tarif edilir; alfa ve hücre sınırları kontrol edilir, kesilen/karışan poz reddedilir. Hareket fazları ayrı sıralanır, ortak Target Size, ölçek, palet, pivot/ayak baseline ve root hareketi korunur. Bozuk kare veya yön yalnız o hücre için ayrı referanslı üretimle yenilenir; kalan kareler RGBA birebir. Sabit görüşte canonical head-core maskesi integer translation ile, uyumluysa nearest ölçekli veya daha küçük miğfer çekirdeğiyle kilitlenebilir; tam/ölçekli/kısmi/red ayrı durum, uyuşmazlık elle inceleme. Onaylı neutral tekrar kullanılabilir; bu yeni AI karesi değildir. Hareket ve kimlik kullanıcı onayı, özel iskelet/video yok.

## Tamamlanma Ölçütleri

- Onaylı şövalyeden yürüyüş preseti ve özel hareket tarifiyle ayrı klip adayları elde edilir; anahtar kare ve tek kare yenileme ile hareket değerlendirilebilir.

## Kapsam Sınırları

- Özel iskelet veya video üretimi yoktur; sheet-first varsayımı ve hedefli kare yenileme uygulanır; istisnalar ürün deneyiyle doğrulanır.
