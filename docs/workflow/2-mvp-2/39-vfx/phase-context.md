# VFX ve Yarı Saydam Efektler

Efekt parçalarından büyü efektleri üretilir; renk saçağı ve kademeli saydamlık iki proje zemini üzerinde ayarlanıp tek şeffaf sheet olarak teslim edilir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

MVP 2’nin dördüncü kabul edilmiş dilimi UI kit, 9-slice, durum teslimi ve VFX akışlarını içerir. Sonraki dilimlerin sırası henüz belirlenmemiştir.

## Alt Fazlar

### VFX Üretimi

Büyü veya görsel efekt tarifiyle yeni efekt adayları üretilir ve görünür kareleri incelenir.

Büyü gibi görsel efekt klipleri üretilir.

### Tekrar Kullanılabilir VFX Parçaları

Daha önce projede saklanan bitmap efekt parçaları yeni efektin üretim girdisi olarak seçilip birlikte kullanılabilir.

Projeye ait efekt parçalarından yeni efektler oluşturulur.

### İki Zeminde Saçak ve Saydamlık Kontrolü

Aynı kare iki farklı oyun arka planında görünür; chroma bulaşması yerel olarak azaltılırken halkanın kendi renginin ve dereceli saydamlığının korunması sınanır.

Aynı sheet kar ve mağara zemininde renk saçağı olmadan, halkanın içinden zemin seçilerek oynar.

## Uygulama kuralları

Gerçek AI VFX sheet ve yerel ölçek/opaklık varyantı birbirinden ayrı kayıtlanır. Kısmi alfa korunur; tek nesne binary-alpha, palet veya büyük bileşen temizliği kendiliğinden uygulanmaz. Arka plan matte kalıntısı, semitransparent glow ve kopuk parıltı iki farklı oyun zemini üstünde incelenir; gerçek Godot oynatmada alfa ve kare süreleri doğrulanır.

## Tamamlanma Ölçütleri

- Kaydedilmiş parçalardan büyü efekti oluşturulur; chroma rengine yakın dış halka iki arka planda kontrol edilip kenar rengi temizlenir. Tek şeffaf sheet kar ve mağarada halkanın rengini ve kademeli saydamlığı korur.

## Kapsam Sınırları

- Yerel alpha kontrolü korunmuş kaynağı kullanır; fiziksel particle simülasyonu veya video üretimi değildir.
