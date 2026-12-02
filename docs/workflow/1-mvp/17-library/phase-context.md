# Kütüphane ve Üretim Geçmişi

Kullanıcı adayları ve onaylı asset’leri ayrıştırarak galeride bulur, arar, etiketler ve üretim geçmişi ile Lineage bilgilerini inceler. Görsel ve yanındaki sürümlü Generation Record proje klasörüyle taşınır.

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

## Uygulama kuralları

Generation Record, taşınabilir sürümlü kayıt sözleşmesinin sahibidir. 05 ve 06 ilk kullanımda bu sözleşmeyi uygular; 15 yerel işlem alanlarını kullanır, 17 üretim/yerel kayıtlarının kalıcı saklanmasını ve yeniden açılmasını sınar. Bu tanım ileri ticket’a çalışma bağımlılığı oluşturmaz. Birebir eski görsel gerekiyorsa kaydedilmiş Source/Revision kullanılır; AI yeniden çağrılmaz. Kaynak ve kayıt birlikte taşınabilir.

### Generation Record sözleşmesi

Tek sürümlü kayıt biçimi, üretim ve yerel türetme için ayırt edilebilir kayıt türleri kullanır. Ortak alanlar: şema sürümü, sonuç ve Source kimliği, varsa Asset/Revision kimliği, bağlı kaynak ve soy ilişkisi, proje göreli dosya yolu, gerçek PNG genişlik/yükseklik, alfa durumu, SHA-256; kullanıcı tarafından seçilen Target Size gerçek Source ölçüsünden ayrıdır.

AI kaydı (Candidate henüz onaylanmamışsa Asset/Revision alanı boş; saf içe alımda AI kimliği yoktur): Generation Job, Candidate Slot, Generation Attempt ve varsa thread/turn/araç kimliği; gerçek sağlayıcı/binary/protokol sürümü, prompt, istenen ayarlar, gönderilen ayarlar, doğrulanabilen gerçekleşen ayarlar, referans rolü/kaynak sürümü/girdi SHA-256 ve gerçekten kullanılan referanslar yalnız sağlayıcı bildirdiyse; bildirilmediyse doğrulanamadı. Desteksiz alanlar null/kullanılamaz; doğrulanmış PNG durumu ile turn terminal durumu, hata nedeni ve kullanıcı onayı ayrı alanlardır.

Yerel kayıt: kaynak ve seçim/maske kimliği ve hash’i, açık renk eşlemesi veya malzeme/işlem kimliği, parametreler, varsa kanonik ondalık uint64 Local Seed, algoritma sürümü ve çıktı hash’i. Saf yerel işlem için AI Attempt uydurulmaz. Aynı Source/maske/parametre/sürümle tekrar eşit RGBA; kayıtlı dosyanın byte-exact tekrarı yeniden kullanım, yeni AI çizimi değildir. Şema doğrulama, proje dışı yol reddi ve bilinmeyen alanların sessizce başarı diye yorumlanmaması gerekir. Günlük cihazdaki iş durumunun, Generation Record taşınabilir sonuç geçmişinin sahibidir; yeniden açılışta hash ve kimliklerle uzlaştırılır.

## Tamamlanma Ölçütleri

- Proje kapatıp açıldıktan sonra şövalye ve üretim kaydı bulunur; etiketle filtrelenir ve kaynak ilişkisi okunur. Katalog yeniden kurulduğunda dosya ve kayıtlar erişilebilir kalır.

## Kapsam Sınırları

- Yerel dosyalar ve sürümlü JSON esas kayıttır; arama indeksi yeniden oluşturulabilir SQLite kataloğudur. Asset ihtiyaç listesi ve bekleyen iş kuyruğu kütüphane değildir.
