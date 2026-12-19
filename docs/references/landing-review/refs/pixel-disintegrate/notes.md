# pixel-disintegrate: kenarda kare karelere dağılan şerit (davranış referansı)

Kapalı kaynaklı bileşen, yalnızca davranış referansı. Kod kopyalanmadı. Önceki not: [paid-recreate.md 5](../../paid-recreate.md#5-aceternity-disintegrating-gallery-piksellerin-parçalanması).

- Kaynak: <https://ui.aceternity.com/interactions/disintegrating-gallery> (önizleme girişsiz açık, kod sekmesi kilitli).
- Dosyalar: `01-start.webp` (boşta), `02-mid.webp` (sürükleme sırasında), `03-end.webp` (bırakıldıktan sonra), `sequence.webp` (12 kare, ms etiketli: boşta kayma, `Replay` girişi, sürükleme, bırakma), `clip.webm` (6 s: boşta + sürükleme + bırakma).
- Kırpma: tuval 774x510.

## Teknik ölçümler

- Tek `<canvas>` **774x510** (1x), **WebGL2** (2D bağlam alınamadı). Sayfa metni "Built on WebGL" diyor. Boşta ve sürüklemede kare başına **5 çizim çağrısı** (`drawElementsInstanced`), her çağrı **690 örnek** (instance). Beş çağrı = beş resim kopyası (üçü görünür, ikisi dışarıda), yatay aralık **308 px** (resim ~270 px + ~38 px boşluk). Yani şerit sonsuz döngü, görünür 3 resim + 2 yedek.
- Karo boyutu (çıkarım): 690 = 23 x 30 → 270x348 resim bölgesinde ~11.7 px kare hücre. Ekranda görünen dağılmış parçalar 6-16 px (hücre rastgele ölçekleniyor).
- **Kare hızı**: headless yazılımsal GL'de ekran görüntüsü alırken ~31-35 çizim/s (ortam sınırı, gerçek donanımda 60 fps beklenir, çıkarım).
- **Boşta kayma hızı**: ofset uniform'u `-40 px/s` sabit (ölçüldü: 0-4.5 s boyunca 10 pencerede -39.2 ... -40.0, ortalama **-40.0 px/s**, içerik sola akıyor). Yani 308 px'lik bir resim periyodu ~7.7 s.
- Bir "zaman" uniform'u ~**0.97 birim/s** artıyor (saniye gibi), `Replay` tıklayınca **0'a sıfırlanıyor** (t≈5.0 s'de 400 → 0.39), `Replay` ekranda 1 kare boş çiziyor (kare 5030 ms boş), ardından resimler 0.4 s içinde yeniden dolu geliyor (çıkarım: giriş animasyonu çok kısa ya da yok).

## Dağılma davranışı

- Dağılma **kendi kenarlarında** (tuvalin sol ve sağ kenarı): sol kenara yaklaşan resmin sol kenarı, sağ kenardaki resmin sağ kenarı kare parçalara ayrılıyor. Kenara yakın karolar küçük, dağınık, yarı saydam, **yatay yönde dışarı** sürükleniyor ve ince yağmur gibi dağılıyor. Ortadaki resim bütün. Bir resim kenardan içeri girerken parçalar toplanıp birleşiyor (ters yön).
- Karolar renk korumalı (parçalar kendi renginde), bazıları 1-2 kare boyunca açık (parlak) görünüyor (örnekleme artefaktı olabilir, çıkarım). Dağılma çizgisi kenardan ~**100-130 px** içeriye kadar uzuyor.
- Piksel netliği: parçalar **keskin kare** (yuvarlak/bulanık değil), kenar yumuşatma yok.

## Sürükleme ve etkileşim (ölçüldü)

- Sürükleme: fare basılı + yatay hareket. Ofset hızı boşta -40 px/s → sürüklerken **-160 ... -211 px/s** (imleç hızına yakın, yaklaşık 1:1 izleme, çıkarım: test imleci ~180 px/s hızla hareket ediyordu).
- Bırakınca: hız **üstel sönümle** -40 px/s'e dönüyor (bırakma anı t≈11.6 s, hız 12.0 s'de -70, 12.5 s'de -49, 13.0 s'de -42.5, 13.5 s'de -40.6, yani zaman sabiti **~0.4 s**, ~1.5 s'de tamamen otomatik kaymaya dönüş). Atalet (fling) var ama kısa.
- Sürükleme sırasında dağılma aynı kenar kuralına bağlı (kenara gelen daha çok dağılıyor), parçalanma hıza göre belirgin artmıyor, yalnızca kenar konumuna (çıkarım, kare görsellerinden).
- Fare hover (sürükleme olmadan): etki yok (`cursor` ölçülmedi). Klavye: denenmedi.
- Üstte `Replay` düğmesi ve `Preview/Code` sekmesi var (sayfa chrome'u).

## Uyarlama notu (çıkarım)

- Bizim "alpha cleanup" için kavram doğru ama **yön yatay değil aşağı**, kenar yerine "silinen arka plan pikselleri". Karo = sprite pikseli (tam sayı), yerçekimi düşüşü. Bu bileşenden alınacaklar: (1) hücre başına rastgele ölçek/ofset, (2) dağılma yoğunluğu konumun fonksiyonu, (3) bırakma sönümü ~0.4 s.
- WebGL şart değil: 690 karo x 5 çizim = ~3450 hücre, Canvas 2D `drawImage` ile 60 fps rahat (çıkarım, ölçülmedi).

## Kapatılan eski boşluklar

- Boşta kayma hızı: **40 px/s** (önceki "40-60 px/s" aralığı daraldı, tek sayı).
- Sürükleme sonrası dönüş süresi: **~1.5 s**, zaman sabiti ~0.4 s (önceki "~0.8 s" ≈ kabaca doğru ama eğri ölçüldü).
- Teknik: WebGL2, instanced, 690 örnek x 5 çizim, 308 px periyot, karo ≈ 11.7 px (çıkarım).
- Açık: gerçek donanım kare hızı, karo başına rastgele sayı dağılımı, klavye etkileşimi.
