# Proje ve Proje Klasörü

Kullanıcı bir projeyi kendi seçtiği klasörde gerçek dosyalarla oluşturur, açar ve yeniden açar; aynı projeye yalnız tek yürütme sahibi yazar.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Kalıcılıkta manifest, görseller ve sürümlü JSON proje dosyalarında tutulur. Proje kataloğu ve kalıcı iş günlüğü ayrı SQLite dosyalarıdır; veri sahipliği ve şema geçişlerinde Rust çekirdeği yetkilidir. Proje klasörü başka cihaza taşındığında cihazdaki eski bekleyen işler yeniden başlatılmaz.

## Alt Fazlar

### Proje Oluşturma ve Klasör Seçme

Kullanıcı örneğin ~/Games/Ormanci/art/ klasörünü seçebilir; ilk manifest ve proje dosyaları, seçilen klasör için yazma sahipliği alındıktan sonra oluşturulur.

Proje, yapısı bozulmadan mevcut veya yeni seçilen klasörde oluşur.

### Tek Yazma Sahipliği

Yeni bir süreç yazma yetkisi alamadığında kayıt, revizyon ya da sağlayıcı işi oluşturmadan açıklanabilir şekilde durur; çökmeden sonraki güvenli sahiplik devri sınanır.

İkinci yazan süreç yazma izni alamaz, mevcut veri bozulmaz ve engel kullanıcıya açıklanır.

### Projeyi Kapatıp Yeniden Açma

Proje kimliği, klasördeki gerçek dosyalar ve üretim kayıtlarıyla yeniden kurulur; yeniden oluşturulabilir katalog veri kaynağının yerine geçmez.

Kapatılıp yeniden açılan projede manifest ve mevcut dosyalar erişilebilir kalır. Dolu proje sınamasında önceden kaydedilmiş görseller ve kayıtlar kullanılır.

## Tamamlanma Ölçütleri

- Mevcut klasörde proje oluşturulur, kapatılıp açılır; görseller ve kayıtlar korunur. İki ayrı süreçte ikinci yazan engellenir, ilk sahibin güvenli biçimde bırakması veya çökmesi sonrasında sahiplik yeniden alınabilir.

## Kapsam Sınırları

- Proje ayrı bir Workspace nesnesi değildir. Dosyalar Mac'te kalır, ayrı bulut senkronizasyonu yoktur; sahiplik mekanizması gerçek süreç deneyleriyle seçilir.
