# Kütüphane ve Üretim Geçmişi

Kullanıcı adayları ve onaylı asset’leri ayrıştırarak galeride bulur, arar, etiketler ve üretim geçmişi ile Lineage bilgilerini inceler. Görsel ve yanındaki sürümlü Generation Record proje klasörüyle taşınır.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

## Alt Fazlar

### Proje Klasöründe Dosya ve Üretim Kaydı

Görselin yanında taşınabilir sürümlü JSON Generation Record tutulur; geçici sağlayıcı URL'si nihai yerel kayıt değildir.

Görsel ve yanındaki sürümlü üretim kaydı Finder'da proje klasöründe görünür ve klasörle taşınabilir.

### Galeri

Katalog yeniden açılışta proje dosyalarını ve görünür aday/onay ayrımını sunar; dosyalardan gerektiğinde yeniden kurulabilir.

Yeniden açılan projede adaylar ve onaylı asset’ler ayrı görünür.

### Arama, Etiket ve Filtre

Ayşe onayladığı şövalyeyi proje galerisi içinde arar, etiketler ve etikete göre görünümü daraltır.

Kullanıcı asset'leri arar, etiketler ve etikete göre filtreler.

### Üretim Bilgisi ve Soy Ağacı

Kullanıcı prompt, ayarlar, kullanılan referans ve kaynak görselin ilişkisini inceleyerek yeni çalışmanın nereden geldiğini anlayabilir.

Seçilen asset'in prompt'u, ayarları ve kaynağı görünür.

## Tamamlanma Ölçütleri

- Proje kapatıp açıldıktan sonra şövalye ve üretim kaydı bulunur; etiketle filtrelenir ve kaynak ilişkisi okunur. Katalog yeniden kurulduğunda dosya ve kayıtlar erişilebilir kalır.

## Kapsam Sınırları

- Yerel dosyalar ve sürümlü JSON esas kayıttır; arama indeksi yeniden oluşturulabilir SQLite kataloğudur. Asset ihtiyaç listesi ve bekleyen iş kuyruğu kütüphane değildir.
