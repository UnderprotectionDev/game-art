# Aday Onayı ve Asset Yaşam Döngüsü

Kullanıcının onayı adayı Asset ve Revision'a dönüştürür; özgün kaynak ve önceki onaylı revizyon korunur, onaylanmamış aday onaylı asset gibi görünmez.

## Alt Fazlar

### Yeni Asset Onayı

Onay öncesinde Candidate, proje kayıtlarında onaylı Asset durumuna geçmez. Bu ayrım galeri hazır olduğunda kütüphanede de doğrulanır. İlk onay bir Asset kimliği ve korunmuş ilk Revision üretir.

Seçilen aday ilk Revision’ıyla yeni Asset olur; pixel art adayı için hedef ölçüde düzeltilmiş önizleme sonraki düzenlemenin başlangıcıdır.

### Düzeltmeyi Revizyon Olarak Onaylama

Mevcut kimliğe ait düzeltme adayı onaylanınca yeni değişmez Revision etkinleşir; başarısız kayıt veya onay bekleyen aday etkin durumu değiştirmez.

Mevcut asset için hazırlanan adayın onayı aynı Asset'e yeni revizyon ekler, öncekini değiştirmez.

### Bağımsız Varyantı Ayrı Asset Olarak Onaylama

Ayrı poz veya farklı kullanılacak renk varyantı, kaynakla soy ilişkisini koruyarak kendi Asset kimliğini kazanır.

Poz veya renk varyantının onayı kaynağından türetilmiş ayrı Asset oluşturur.

### Uygulama kuralları

Doğrulanmış Candidate, bağlı Generation Attempt terminal başarısı olmasa bile 05’in aday mevcut durumlarında onaylanabilir; bozuk/eksik PNG onaylanamaz. Onay işin durumunu değiştirmez, Source korunur ve soy kaydı gerçek Attempt ile bağlı kalır. Kullanıcının seçtiği aday dışında başka aday onaylanmaz.

## Tamamlanma Ölçütleri

- Yeni şövalye onayı ilk Revision’ı oluşturur. İlk onaydan sonra şövalyenin onaylı Revision’ından açılan düzeltme adayının grid ayarı değiştirilip onaylandığında aynı Asset’e yeni Revision eklenir. Başarısız kayıt ve onaysız değişiklik aktif revizyonu veya kaynakları değiştirmez.
- Ayşe dört üretim adayını hedef ölçüde karşılaştırır, şövalyeyi onaylar ve bu Revision’ı referans olarak seçip yeni bir poz üretir. Poz onaylandığında ayrı Asset oluşur ve şövalyenin ilk Revision’ı korunur.

## Kapsam Sınırları

- Candidate, Asset ve Revision ayrı anlamlara sahiptir. Export ve Delivery Status onayla birlikte otomatik değişmez; çöp kutusu ve revizyona geri dönüş MVP 2 kapsamındadır.
