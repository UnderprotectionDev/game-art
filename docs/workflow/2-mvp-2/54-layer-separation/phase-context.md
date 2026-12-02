# Katmanlara Ayırma

Görsel bileşenleri ayrı katmanlara ayrılır; yerel ayırma algoritmasının doğruluğu örneklerde doğrulanır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Uygulama kuralları

Yeni asset mümkünse baştan ayrı parça atlası/katman olarak üretilir; her kaynak PNG, rolü ve konumu korunur. Düz görselde görünür alpha bileşeni ve semantik rol önerilerinden işaretli çekirdekler çıkar; renk farkı, mesafe ve bağlı komşuluğu dikkate alan marker tabanlı en kısa yol ile belirsiz sınır paylaştırılır. Onaylı çekirdekler sabit tutulur. Kullanıcı label fırçası/maske ile sınırı düzeltebilir. Eşik/temizleme ancak açık profil ve önizleme ile uygulanır; korunan görünür her RGBA pikseli tek katmana atanır ve aynı koordinatta birebir yeniden birleştirilir. Atılan düşük alfa/noise sayısı raporlanır, özgün Source korunur. Örtülü orijinal pikseller geri getirilemez, doldurma gerekiyorsa yeni tahmini aday ayrı onaylanır. Parallax/PSD downstream tüketici, otomatik kusursuz katman garantisi yok.

## Tamamlanma Ölçütleri

- Örnek görsel ağaç, dağ ve gökyüzü gibi ayrı kullanılabilir katmanlara ayrılır ve kullanıcı her katmanın doğruluğunu inceleyebilir.

## Kapsam Sınırları

- Algoritma ve doğruluk deneyle belirlenir; katmanlı çizim editörü değildir. Parallax ve PSD bu çıktıyı kullanan ayrı yeteneklerdir.
