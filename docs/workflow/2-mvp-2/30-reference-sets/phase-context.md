# Referans Setleri ve Karakter–Poz Referansı

Kullanıcı görselleri amaca göre Reference Set olarak saklar ve aynı stilde yeni karakterler üretir. App-server karakter ile pozu ayrı görsel girdileri olarak destekler; oturum uyumluluğu denetlenir, tek görselde karakter varsayılandır ve kullanıcı seçimle pozu metinde tarif edebilir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

## Alt Fazlar

### Stil ve İçerik Referans Setleri

Kullanıcı beğendiği görseli stil, konu veya poz gibi rolüyle saklar ve aynı stilde yeni karakter üretirken seçebilir.

Seçilen görseller amaçlarıyla referans seti olarak saklanır.

### Karakter ve Poz Referansıyla Üretim

Onaylı şövalye ile saldırı pozu ayrı görseller olarak destekleniyorsa birlikte seçilir. Tek görsel desteğinde gönderilecek görsel açıkça gösterilir ve değiştirilebilir.

Gönderilecek görsel üretimden önce görünür; tek görsel desteğinde onaylı karakter varsayılandır ve poz metinle tarif edilir.

## Uygulama kuralları

App-server karakter ve poz için iki ayrı PNG alabilir. Kullanıcı gerçek gönderilecek görseli, rolü ve kaynak sürümü görür; prompt rollerini açıkça belirtir, iş kaydına gönderilen girdi hash’leri ve varsa araçtan doğrulanmış inputImages ayrı yazılır. İki referans tek gerçek deney örneğinde gözlendi; başlangıç ürün arayüzü en fazla iki referans gönderir (oturum tek girdiye düşebilir). Üçüncü veya daha fazla girdi ancak belgelenmiş kapasiteye ek olarak gerçek izinli oturumda her açılacak girdi sayısı sınanıp 30.02 kabul kaydına yazıldıktan sonra etkinleşir; desteksiz seçim açıkça engellenir, sessiz kırpma yoktur. Karakter/poz sonucu ayrı onaylanır; kimlik/poz native deterministik parametresi değildir. Oturum birden fazla girdi alamazsa tek referans seçimi ve metin pozu alternatifi sunulur; kullanıcının onayı olmadan başka referansa düşülmez.

## Tamamlanma Ölçütleri

- Stil ve poz referansları saklanır; aynı tarz goblin ve şövalye saldırı pozu adayları üretilir. Gönderilecek görseller önceden görülür, tek girişte karakter varsayılanı değiştirilebilir ve poz metinle tarif edilebilir.

## Kapsam Sınırları

- Çoklu görsel desteği koşulludur. Set kayıtları model eğitimi değildir; üretime giden bütün kuralların ve sürümlerin denetimi ayrı bağlam özelliğindedir.
