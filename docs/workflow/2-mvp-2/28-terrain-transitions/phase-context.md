# Bağlantılı Arazi Geçişleri

Ayrı Terrain Transition atlasları ortak taban tile kimliğiyle uyumlu hazırlanır; aynı yoldaki kaynak değişiminde yalnız bağlı atlas eski görünür ve yeniden hazırlama kullanıcı tarafından başlatılır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 2. teslim diliminin ürün yolculuğuna katkı verir.

## Alt Fazlar

### Bağlantılı Arazi Geçişleri

Çim–toprak ve taş–kar örneklerinde ayrı atlaslar, ortak taban tile kimliği ve kenar ilişkileriyle hazırlanır.

Ayrı geçiş setleri ortak taban tile ile uyumlu birleşir.

### Kaynağı Değişmiş Atlası Gösterme

Çim PNG'si aynı dosya yolunda değiştiğinde katalog yalnız etkilenmiş atlası eski gösterir; kullanıcı yeniden hazırlayıp dikiş kontrolünü başlatır.

Aynı yolda değişen tile'dan sonra yalnız bağlı atlas eski görünür ve yeniden hazırlamayı kullanıcı başlatır.

## Uygulama kuralları

İki gerçek kaynak için yerel köşe tabanlı terrain geçişi hazırlanır: 4 köşenin 16 bit durumu ve iki merkez seçeneği ile 32 tile örnek profili. Kenarda sıfırlanan merkez ağırlığı ve aynı köşe/kenar örnekleri ortak kenar eşitliğini sağlar. Genel biome/tile biçimleri ayrı değerlendirilir; 32 tile bütün haritaların zorunlu sayısı değildir. Uyumlu yatay/dikey tile çiftleri RGBA karşılaştırılır; gerçek Godot TileSet terrain connect fırçasıyla geçiş doğrulanır. Kaynak değişince etkilenen atlas işaretlenir ve kullanıcı yeniden teslim eder; atlas kimlikleri ve diğer map hücreleri korunur. Boş zemin ve başka biome ayrı profil.

## Tamamlanma Ölçütleri

- Çim–toprak ve taş–kar atlasları hazırlanır; aynı yoldaki çim değiştirilip proje açıldığında yalnız çim–toprak eski görünür. Kullanıcı güncel atlası üretip dikişi önizler.

## Kapsam Sınırları

- Otomatik yeniden üretim varsayılmaz. Ortak taban kimliği ve bağımlılık güncelliği arazi geçişlerine özgüdür; gerçek harita boyama motor teslimindeki görevdir.
