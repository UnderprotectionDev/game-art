# UI Kit ve Durum Görselleri

Kullanıcı yazısız panel ve istenen düğme durumlarıyla oyun arayüzü hazırlar. Her durum ayrı onaylanır, eksik durum görünür ve yalnız o görsel tamamlanabilir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

## Alt Fazlar

### Yazısız UI Kit Üretimi

Panelde yazı ve harf kalıntısı olmadan görsel hazırlanır ki motor aynı PNG üzerinde farklı başlık kullanabilsin.

Panel yazı kalıntısı olmadan hazırlanır; düğme, çerçeve ve diğer arayüz görselleri üretilir.

### Durum Görsellerini Ayrı Onaylama

Hazır, beklemede ve kullanılamaz görselleri ayrı durumlar olarak ele alınır. İki onay diğer durumun tamamlanmış sayılmasına yol açmaz.

Her durum ayrı onaylanır; eksik durum görünür ve yalnız o üretilir.

## Tamamlanma Ölçütleri

- Envanter paneli yazısız üretilir; büyü düğmesinin hazır ve beklemede onayından sonra kullanılamaz durumu eksik görünür ve sadece bu görsel tamamlanır.

## Kapsam Sınırları

- Panel içinde sabit başlık yoktur. Gerçek 9-slice ve Godot Theme teslimi kendi özelliklerine aittir; oyun arayüzü kodlanmaz.
