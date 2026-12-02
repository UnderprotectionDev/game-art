# Klip Düzenleme ve Oynatma

Kullanıcı kareleri seçer, sıralar ve gizler, süreleri timeline'da ayarlar, döngüde oynatır ve pivotla ayak hizasını sabitler.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

Kare süreleri ve pivot Rust belge modelinde kalır. Canvas 2D’nin hedef kare süresini karşılamadığı ölçülürse PixiJS/WebGL2 değerlendirilir; bu geçiş şimdiden zorunlu sayılmaz.

## Alt Fazlar

### Kare Seçimi, Sıralama ve Gizleme

Kullanıcı klipte bir kareyi siler, yerini değiştirir veya gizler; gizli kare oynatma ve teslimde kullanılmaz.

Kareler silinir, sıralanır ve bozuk kare gizlenir.

### Timeline ve Onion Skin

Komşu kareler üst üste incelenir ve Frame süreleri ayrıdır; yere basış örneğinde bir kare komşusunun iki katı süre alır.

Kare süreleri ayarlanır ve komşu kareler onion skin ile görünür.

### Döngüde Oynatma ve Döngü Karşılaştırması

Oynatma sırasında son kare ile ilk kare karşılaştırılır; yerel ölçüm olası sıçramayı işaretler ancak kasıtlı beklemeyi kabul edip etmeme kullanıcı kararıdır.

Olası takılmalar işaretlenir; son–ilk kare geçişi karşılaştırılıp son seçimi kullanıcı yapar.

### Pivot ve Ayak Hizası

Frame pivot ve hizalama ayarlarıyla ayak hattı ve konum tutarlı hâle getirilir; komşu kareler birlikte incelenir.

Pivot ile ayak çizgisi bütün karelerde sabitlenir.

## Uygulama kuralları

Kare sırası, görünürlük, süre, pivot, ayak baseline ve açık root height bağımsız düzenlenir. Yere basan kareler aynı taban, hava karesi seçilen root offset; clip canvas tüm kareleri kesmeden kapsar. Önceki neutral frame bitişte aynı PNG olarak kullanılabilir; yeni AI karesi sayılmaz. Loop ölçümü görsel takılmayı işaretler fakat otomatik doğal hareket onayı değildir.

## Tamamlanma Ölçütleri

- Klipte bir kare gizlenir, basış süresi iki kat yapılır, kare sırası ve pivot değiştirilir; döngüde görülen ayak çizgisi ve süreler beklenen görünümü verir. Döngü uyarısı kasıtlı bekleme ile gerçek sıçrama örneklerinde sınanır.
- Kullanıcı düzenlenmiş klibi onaylar. Görünür kareler, sıra, süre ve pivotlar onaylı Revision ile yeniden açılır. Sonraki düzenlemeler yeniden onaya kadar bu Revision’ı korur.

## Kapsam Sınırları

- Animation Clip zamanlama bilgisini Sprite Sheet'ten ayrı tutar. Ara kare üretimi, collider, kemik ve özel hareket aktarımı yoktur.
