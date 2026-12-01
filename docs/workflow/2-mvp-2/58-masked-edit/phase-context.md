# Maskeli Bölge Düzenleme

PRD 0 maske desteğini doğruladıysa seçilen bölge yeniden üretilir ve seçim dışındaki RGBA değerleri korunur; doğrulanmadıysa özellik kullanılamaz gösterilir ve tam görsel düzenlemesi garantisiz ayrı işlem olarak sunulur.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Tamamlanma Ölçütleri

- Destek varsa 32×32 miğfer düzenlemesi konum kayması olmadan yerleşir ve yüz, kalkan, tüm seçim dışı RGBA pikselleri özgün sprite ile birebir karşılaştırılır. Destek yoksa kullanılamaz durum ve tam görsel düzenleme yedeği görülür.

## Kapsam Sınırları

- PRD 0 maske desteğini doğrularsa seçim dışındaki piksellerin korunması sınanır. Destek doğrulanmazsa kullanılamaz durum ve tam görsel düzenleme seçeneği sınanır. Kalite seviyesi ve ara görsel desteği kendi PRD 0 sonuçlarına göre değerlendirilir.
