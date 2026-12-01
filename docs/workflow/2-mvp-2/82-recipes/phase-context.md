# Üretim Reçeteleri ve Kısa Form

Kullanıcı üretim zincirini reçete olarak kaydeder, hazır reçeteleri ayrı sihirbaz olmadan kısa formdan çalıştırır ve işe gidecek girdileri yalnız o çalıştırma için değiştirir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### Zinciri Reçete Olarak Kaydetme

Çalışan üretim ve düzeltme adımları değiştirilebilir girdileri ve seçilen teslimiyle tanımlanır; daha sonra aynı Recipe tekrar çalıştırılabilir.

"Karakter üret, arka planı kaldır, sheet yap" zinciri reçete olur.

### Çalıştırmaya Ait Girdiler

Kısa formda ikinci karakter ve işe gönderilecek bağlam seçildiğinde seçim tek Recipe Run'a aittir; kayıtlı reçete veya şövalye teslimi değiştirilmez.

Formdaki seçimler o işe aittir ve kayıtlı reçeteye yazılmaz.

### Hazır Reçeteyi Kısa Formdan Çalıştırma

Kullanıcı uygulamayla gelen karakter–yürüyüş–sheet reçetesini ayrı bir sihirbaz açmadan kısa formda seçip başlatabilir.

Uygulamayla gelen reçete kısa formdan çalışır ve iş normal iş kaydına düşer.

## Tamamlanma Ölçütleri

- Hazır karakter–yürüyüş–sheet reçetesi formdan çalışır; bu fazda kaydedilen üretim ve temizleme zinciri ikinci karakterle çalıştırılınca ayrı teslim oluşur, önceki teslim ve kayıtlı Recipe değişmez.

## Kapsam Sınırları

- Ayrı sihirbaz ekranı yoktur. Recipe Run ile Recipe tanımı ayrıdır; bağımlılıklar, ara onay, devam ve koşullu toplu çalışma ayrı özelliklerdir.
