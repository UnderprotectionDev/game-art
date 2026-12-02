# Godot 4 UI Theme Teslimi

Theme dosyasında dilim sınırları, normal ve devre dışı görünümler hazırdır. Beklemede durumu ayrı PNG ve manifest kaydıyla gelir, tek durum yeniden teslim edildiğinde diğer bağlantılar korunur.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

## Uygulama kuralları

Onaylı UI nine-slice sınırları StyleBoxTexture ve Theme kaynaklarına aktarılır. Motorun tanımadığı durum ayrı PNG/manifest; yalnız seçilen durumun yeniden teslimi diğer dosya/resource yollarını değiştirmez. Gerçek Godot import ile iki boyutta köşe/kenar korunumu ve durum eşlemesi sınanır.

## Tamamlanma Ölçütleri

- Godot 4'te aynı panel görseli ile iki başlık ve genişlik denenir; normal/devre dışı eşlemeleri doğru çalışır. Beklemede görseli aynı res:// yoluna yeniden teslim edilince mevcut üç durum bağlantısı korunur.

## Kapsam Sınırları

- Godot'da karşılığı olmayan durum ayrı PNG ve manifest kaydıdır; oyun kodunda gösterimini kullanıcı yapar. Motor eklentisi ve diğer motorlar dahil değildir.
