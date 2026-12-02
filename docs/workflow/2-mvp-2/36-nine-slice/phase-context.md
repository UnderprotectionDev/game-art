# 9-Slice Panel ve Başlık Önizlemesi

Kullanıcı 9-slice sınırlarını ayarlar, aynı PNG üzerinde iki genişlik ve iki örnek başlıkla metnin sığdığını ve köşelerin biçimini koruduğunu görür.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 4. teslim diliminin ürün yolculuğuna katkı verir.

## Uygulama kuralları

Yerel nine-slice işleminde dört köşe değişmez, kenarlar ve merkez seçili yönteme göre uzatılır/döşenir. Dilim sınırları manuel düzeltilebilir; kaynak PNG ve metin ayrı, iki genişlik ve iki başlıkta taşma ve dört köşe RGBA eşitliği sınanır. Her panel için otomatik sınır garantisi yok.

## Tamamlanma Ölçütleri

- Aynı yazısız PNG için dilim sınırları ayarlanarak dar Eşyalar ve geniş Görev eşyaları başlığı denenir; her iki örnekte metin sığar ve köşeler biçimini korur.

## Kapsam Sınırları

- 9-slice görsel önizlemesidir, font düzenleme veya çalışan UI bileşeni üretimi değildir; motor formatı ayrı teslimdir.
