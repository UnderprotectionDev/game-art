# Teslim Öncesi Kalite Kontrolü

Teslim öncesi ölçü, format, saydamlık, piksel grid, döngü, eksik asset/durum ve hedef motor uyumu yerel olarak kontrol edilir; AI oturumu gerekmez.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Uygulama kuralları

Teslim kalite kontrolü native model kalite seviyesi değildir. Seçili hedef ölçü, gerçek alfa, boş hücre/kırpılma, grid, palet, silhouette, loop son-ilk, yön ve atlas coverage denetlenir. Hatalı/şüpheli sonuç nedenleri görünür; el ile düzeltme veya hedefli tekrar istek yapılabilir. Otomatik skor estetik/kimlik/semantik onay değil. Yerel denetimler internetsiz ve AI çağrısız çalışır.

## Tamamlanma Ölçütleri

- Örnek sprite/klip teslim öncesinde ölçü, şeffaflık, grid, döngü ve hedef teslim açısından denetlenir; eksik durumlar görünür. İnternet kesikken yerel kontrol aynı çalışır.

## Kapsam Sınırları

- Otomatik onay veya harici motor kontrolü vaat edilmez; kullanıcı son görsel kararı verir. MVP'nin temel PNG doğrulaması ayrıca korunur.
