# Düzensiz Sheet Dilimleme

Düzensiz sheet'te önerilen kesimler düzeltilir; kopuk parçalar konumları korunarak aynı eşyanın şeffaf PNG'sine alınır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Uygulama kuralları

Bağlı alfa bileşenleri ve yakınlık/renk uyumuyla ayrık eşya ve kopuk parıltı önerilir. Temas eden öğelerde ince bağlantı/renk sınırı ile ayrım; aynı renk veya geniş overlap durumunda kullanıcı işaretleri ve label fırçası. Belirsiz veya eksik sahiplik otomatik kabul edilmez. Onaylı işaretler sabit, beklenen eşya sayısı ve görünür sahiplik doğrulanır; çekirdeksiz/ilişkisiz bileşen kullanıcı incelemesine gider. Eşik/noise temizliği açıkça raporlanır. Korunan her görünür RGBA tam bir sprite’a atanır; gruplar içindeki konum ve transparan padding korunur, tekrar birleştirme exact. Görünmeyen orijinal doku geri kazanılmaz.

## Tamamlanma Ölçütleri

- Önerilen kesimlerde iksir ve kopuk parıltısı tek gruba alınır, bitişik anahtarın sınırı düzeltilir; iki ayrı şeffaf PNG açıldığında parıltı konumu korunur.

## Kapsam Sınırları

- Yerel, çevrimdışı sheet dilimlemesidir. Animasyonun sheet'e paketlenmesi ayrı özelliktir.
