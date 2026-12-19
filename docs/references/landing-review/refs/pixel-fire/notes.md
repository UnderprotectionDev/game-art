# pixel-fire: kare hücreli alev CTA arka planı (davranış referansı)

Kapalı kaynaklı şablon, yalnızca davranış referansı. Kod kopyalanmadı. Önceki not: [paid-recreate.md 7](../../paid-recreate.md#7-reactbits-pro-8-bit-şablonu-piksel-düğmeler-ve-piksel-alev-cta). Düğme geometrisi ayrı: [notched-button](../notched-button/notes.md).

- Kaynak: <https://rbp-8-bit-template.vercel.app/> (sayfa sonundaki "Make your next video in minutes" CTA bölümü).
- Dosyalar: `01-start.webp`, `02-mid.webp`, `03-end.webp` (CTA bölümü, tuval kırpması 1214x601), `sequence.webp` (12 kare, ms etiketli), `clip.webm` (6 s).

## Ne yapıyor

Beyaz zemin üstünde bölümün altından yükselen, **kare hücreli** (piksel adımlı) alev silueti. Alev yarı saydam: alt kısım soluk sarı (örneklenen alt piksel ~#FCE49E), ortası şeftali (~#F8D1AD / #F6CCA4), kenar/uçlar pembeye çalan (~#F3C2AF), bazı uçlarda gül rengi. Alev başlık ve düğmelerin **arkasından geçiyor** (metin okunur kalıyor, alev düşük doygunlukta). Siluet sürekli şekil değiştiriyor: yükselip alçalan sivri tepeler, kenarlarda kopan tek hücre kıvılcımlar (yukarıda ayrı kareler).

## Teknik ölçümler

- Tuval: `<canvas>` **1214x601**, hesaplanan `image-rendering: auto` (piksel görünümü hücreyi shader'ın kendisi çiziyor, CSS ölçekleme yok). Sınıf: `relative -bottom-6 h-full w-full`, bölümün altında 24 px taşıyor.
- **Bağlam WebGL2** (`getContext('webgl2')` var, `getContext('2d')` null, `antialias:false`, `preserveDrawingBuffer:false`). Önceki notta "Canvas 2D Doom-fire" yazıyordu: **yanlıştı, düzeltildi**. Tek bir tam ekran çizim çağrısı kare başına (kare başına 1 `draw`).
- **Hücre boyutu**: ekran görüntüsünden dikey/yatay renk sınırı aralıkları 9 ve 10 px dönüşümlü → hücre ≈ **9.5 px**. 1214/9.5 ≈ **128 sütun**, 601/9.5 ≈ **63-64 satır** (çıkarım: ızgara 128x64'e yakın, shader içinde `floor` ile hücreye kuantalama).
- **Tetik**: sayfa yüklenince 1 kare çiziliyor, sonra döngü **bölüm görünür olunca** başlıyor (IntersectionObserver benzeri, çıkarım). Zaman uniform'u görünürlükte **0'dan** başlıyor ve **0.4 birim/s** artıyor (ölçüldü: 0.013 → 0.033 → 0.053 → 0.08 ardışık çağrılarda, ~50 ms'de 0.02). Başlangıçta özel bir "büyüme" yok, alev baştan dolu.
- **Kare hızı (kritik bulgu):** zaman değişkeni sürekli (kuantalanmamış) artıyor ve her `requestAnimationFrame`'de bir kez çiziliyor, yani render hızı **ekran hızı (60 fps)**. Siyah-beyaz "12 fps hissi" **yok**. Hücre içindeki renk ve siluet gürültü eşiğini geçtikçe hücre hücre değişiyor, yani görsel "kare" kuantalaması **uzamsal** (hücre), zamansal değil.
  - Yöntem: `performance.now` ve `requestAnimationFrame`'i sanal saatle değiştirip 1/60 s'lik adımlarla ilerletip her adımda alev bölgesinin ekran görüntüsü hash'ini karşılaştırdım (4 s'lik atlamadan sonra 150 adım): adımların **~%39'unda** (58/150, yani ~23 değişim/s) görüntü değişti, ardışık değişim aralıkları 1-9 adım (çoğu 1-3 adım = 17-50 ms). Yani alev **düzensiz aralıkla** (ortalama ~43 ms) yeniden şekilleniyor, sabit bir fps adımı yok. Bu ölçüm gerçek tarayıcı hızında değil, sanal saatte, ve ekran görüntüsü karşılaştırmasının kendi kısıtları var (çıkarım).
  - Headless yazılımsal GL'de gerçek render hızı yaklaşık 7 çizim/s'ye düşüyor (ölçüldü: 6 s'de 41 çizim), bu **sayfanın değil ortamın** sınırı. Kare zamanlarını bu yüzden alamadım, sanal saat yöntemini kullandım.
- Süreklilik: önceden yazılı bir döngü yok, 14 s boyunca tekrar yok (siluet sürekli değişiyor, çıkarım: gürültü zamana bağlı, periyot ölçülmedi).
- Hero'daki ayrı piksel bulutu: `<canvas>` 508x456, **2D** (ekranda 607x545, ~1.2x), ~30 px kare hücre (~17x15), her hücre kendi fazında opaklık/renk değiştiriyor. Bu alev değil, ayrı bileşen.

## Etkileşim

Fare/hover/klavye etkisi bulunamadı: alev imleci izlemiyor. Üstündeki düğmeler normal bağlantı.

## Uyarlama notu (çıkarım)

- Bizde doğrudan Canvas 2D ile hücre ızgarası + 8-9 px hücre (örn. 120x… sütun) aynı görünümü verir, WebGL şart değil. Alev "ısı" dizisi + sönümleme (Doom-fire tipi) yeter, ama burada gözlenen davranış **zaman-sürekli gürültü eşikli siluet** (hücre rengi eşikle geçiyor), klasik ısı yayılımından daha yumuşak sıçrıyor. Piksel kimliği için **tam sayı hücre** (8 px) ve renk basamakları (4-5 ton) tercih.
- Alevin yarı saydamlığı ve metnin arkasından geçmesi önemli (okunabilirlik).

## Kapatılan eski boşluklar (paid-recreate.md "İncelenemeyen")

- 8-bit alev **hücre boyutu**: ≈ 9.5 px, ~128x64 ızgara (kapandı, ölçüldü).
- 8-bit alev **kare hızı**: render 60 fps sürekli zaman, 8-12 fps hissi **yok**; kuantalama uzamsal (kapandı, sanal saat yöntemi, çıkarım payı var).
- Bağlam türü WebGL2 (önceki "Canvas 2D" varsayımı düzeltildi).
- Açık: gerçek donanımda kare süresi, alevin zaman periyodu, palet tam rampa değerleri (yalnızca örneklenen 3-4 renk).
