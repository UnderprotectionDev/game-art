# Üretime Giden Bağlam ve Sürümlü Girdiler

Kullanıcı üretimden önce işe gidecek referansları, sürümlerini ve kuralları görür ve yalnız o iş için değiştirir; kullanılan sürümler kaydedilir ve sonraki işte eski ya da güncel sürüm seçilir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### İşe Gidecek Bağlamı İnceleme

İşin öncesinde hangi referans sürümü ve hangi kuralın gerçekten gönderileceği görünür; kullanıcı açıyı yalnız bu üretimden çıkarabilir.

Yalnız seçilen girdiler kullanılır; çıkarılan kural ve bağlanmayan not işe girmez.

### Kullanılan Girdi Sürümlerini Sabitleme

Dosya aynı yolda yeni içerikle değişse bile önceki işin görsel ve metin sürümleri kayıtla ilişkili kalır; kullanıcı yeni iş için eski ya da güncel sürümü seçer.

Kaynak aynı yolda değişse de kayıtta o günkü sürüm görünür ve yeni işte eski veya güncel sürüm seçilebilir.

## Uygulama kuralları

App-server imageGeneration gerçek inputImages hash’leri varsa gönderilen sabitlenmiş referans hash’iyle karşılaştırılır; bulunmayan metadata doğrulanmış sayılmaz.

## Tamamlanma Ölçütleri

- Seçili referans sürümleri ve kurallar gerçek Codex girdisi ve kaydıyla karşılaştırılır. Çıkarılan kural ve bağlanmayan hikâye notu gönderilmez; aynı yolda değişen görselden eski veya güncel sürüm sonradan seçilebilir.

## Kapsam Sınırları

- Yalnız seçilen girdiler kullanılır. İşe özgü değişiklik kalıcı proje kuralını veya kayıtlı reçeteyi kendiliğinden değiştirmez.
