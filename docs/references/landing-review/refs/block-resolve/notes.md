# block-resolve: iri bloktan keskine çözülme (davranış referansı)

Kapalı kaynaklı bileşen, yalnızca davranış referansı. Kod kopyalanmadı, sitelerin JS/CSS kaynağı kaydedilmedi. Her sayı Playwright (Chromium headless, 1440x900, dsf 1) ile ölçüldü. Doğrudan gözlenmeyen her şey "çıkarım" diye işaretli.

Önceki canlı notlar: [paid-recreate.md 3b](../../paid-recreate.md#3b-kokonut-image-generation-card-kaba-pikselden-keskine-ardından-dört-varyasyon) ve [3a](../../paid-recreate.md#3a-kokonut-dither-reveal-hero-ditherdan-görüntüye).

Dosyalar: `kokonut-imagegen-{01-start,02-mid,03-end}.webp`, `kokonut-imagegen-sequence.webp`, `kokonut-imagegen-clip.webm`, `kokonut-dither-{01-start,02-mid,03-end}.webp`, `kokonut-dither-sequence.webp`, `kokonut-dither-clip.webm`.

Ölçüm notu: kare yakalama `page.screenshot` döngüsüyle (her kare ~30-50 ms) yapıldı, adım sayacı ise sayfada `MutationObserver` + `requestAnimationFrame` ile ms çözünürlüğünde okundu. Yani sayaç zamanları kare zamanlarından daha güvenilir. Yakalama yükü süreleri birkaç yüzde uzatmış olabilir (çıkarım).

## A. Kokonut Image Generation Card

- Kaynak: <https://kokonutui.pro/preview/ai/image-generation-card>
- Tetik: `Generate` tıklaması. Beklemede hiçbir şey hareket etmiyor (animasyon yok, `getAnimations()` boş).
- Ana tuval: `<canvas>` 382x287 CSS px (`width/height` attribute aynı, yani 1x), `image-rendering` hesaplanan değeri `auto`. Dört küçük resim de ayrı canvas (90x90). Tuval 2D mi WebGL mi ölçülmedi (çıkarım: 2D, çünkü hash örneklemesi `drawImage` ile okunabildi).
- Süre: sayaç `Step 0/30` t=44 ms, `Step 29/30` t=1601 ms, sayaç etiketi t=1651 ms'de `1152 x 864 · Seed 97621`'e dönüyor. Yani **30 adım, toplam ~1.65 s**, adım başına ~50-55 ms (adım n ≈ 44 + 53n ms, çok düzgün, hafif titreyen aralık 33-70 ms).
- Her adımda blok boyutu küçülüyor, kareler **kare hücre** (mosaic), yatay şerit gibi değil. Görüntüden ölçülen hücre adımı (px, tuval içinde, 1x): ~26 (adım 2) → 23 → 20 → 16 → 13 → 10 → 8 → 6 → 4 → 3 (~1.1 s, adım ~20) sonra hücre kalmıyor, bilinen son görüntüye geçiyor. Yani yaklaşık **11-12 ayrık seviye**, her biri ~0.8 oranında küçülüyor (geometrik). Başlangıç ızgarası ~15 sütun x ~11 satır.
- Easing hissi: blok boyutu hızlı küçülüyor, ilk 600 ms'de 26 → 10 px (çözülmenin %60'ı), son 500 ms ince ayar. Yani **ease-out** (çıkarım, kare aralığından).
- Aynı anda: görüntünün hemen altında ince ilerleme çizgisi soldan sağa doluyor (adım sayısına bağlı, doğrusal). Düğme metni `Generate` → `Generating` (düğme koyulaşıp yarı soluk). Alttaki 4 küçük resim soluk bir ara hâle düşüyor (opaklık düşüyor, eski içerik soluk kalıyor), bitince **kademeli olarak yeni içerikle doluyor** (3. ve 4. resim 1-2 kare geç, boş beyaz kutudan dolu hâle). İlk küçük resim seçili çerçeveli geliyor.
- Canvas hash örneklemesi (24x24 küçültme): 18 ayrı yeniden çizim. İlk ~14 adımda hemen her adımda (50 ms), son adımlarda ~170 ms aralıkla (örnekleme düşük çözünürlüklü, ince değişimler kaçmış olabilir, çıkarım).
- Sonuç görüntüsünün paleti yeni (adaçayı yeşili), başlangıçtaki sıcak kahve paletten farklı. Tohum etiketi değişiyor (`Seed 89702` → `Seed 97621`).
- Etkileşim: tıklama sonrası tekrar tıklama denenmedi (düğme `Generating` iken devre dışı gibi duruyor, çıkarım).

## B. Kokonut Dither Reveal Hero

- Kaynak: <https://kokonutui.pro/docs/components/heroes#dither-reveal-hero>
- Tetik: sayfa yüklenince (bileşen görünürken) otomatik. Sağdaki kartta `New seed` düğmesi var: tıklayınca **aynı dizi baştan** oynuyor (adım 01/30'dan, aynı tempo), tohum sayısı değişiyor (`seed 48138`).
- Tuval: `<canvas>` 533x400 (1x), 2D (hash okunabildi). Yazı makinesiyle yazılan istem aynı anda ilerliyor ("A low sun over still water, three folded ridges, ink on paper"), imleç `|`.
- Sayaç: `step 03/30` t=8 ms ... `step 29/30` t=2961 ms, `done 30/30` t=3081 ms (probe adım 0-2'yi kaçırdı, saat sıfırlama gecikmesi). **30 adım, ~3.4-3.5 s toplam**, adım başına ~**117 ms** (adım n zamanı ≈ 117n). Önceki notta yazan "36 adım / 60 ms / 2.2 s" yanlıştı, düzeltildi.
- Görsel kademeler (ölçülen dither hücre adımı, px): 19 (t=0) → 17 (150 ms) → 12 (310 ms) → 11 → 9 (600 ms) → 7 → 6 (900 ms) → 4 (1.1 s) → 3 (1.3-1.5 s) → 2 (1.7 s) → ~1-2 px ince Bayer deseni (2.1-2.5 s) → 2.9 s'de gri tonlamalı **yumuşak görüntü** (dither tamamen bitiyor, 3.1 s `done`). Yani yaklaşık **10 belirgin hücre seviyesi** + son "yumuşak tona çözülme" adımı. Her hücrede tek bir **kare nokta** var (iri hücrede siyah kare, küçüldükçe noktalar sıklaşıyor), zemin açık gri #F5F5F5 civarı.
- Renk: **turuncu bölge** (güneş #F15A2D civarı, yansımadaki kıvılcım noktaları) dither'a girmiyor, baştan düz turuncu iri bloktan başlıyor ve sonda tam daire oluyor. Gri tonlar siyah-beyaz ikili ile başlıyor, son 0.8 s'de ara griler beliriyor.
- Canvas hash: 20 yeniden çizim (adım 3-14 arasında her adımda, sonra 16, 18, 20, 24, 27, 28, 29, done). Yani hücre boyutu ilk ~1.6 s her adımda değişiyor, son 1.5 s'de yalnızca birkaç kez (çıkarım: adım adım değil seviye sıçraması).
- Easing: hücre boyutu geometrik azalıyor (hızlı başlangıç, yavaş son), kenar yumuşatma yok. `getAnimations()`: yalnızca `pulse` (2 s, doğrusal) ve `spin` (1 s) CSS animasyonları, bunlar sayaç/durum noktasının (küçük) süsü. Çözülmenin kendisi canvas içinde JS (çıkarım).
- 9 s boyunca ek döngü yok, `done` durumunda duruyor.

## Çıkarım ve uyarlama notu

- İki bileşen **farklı kuantalama** kullanıyor: imagegen **mozaik ortalaması** (düz renk kare bloklar, hücre başına tek renk), dither **sıralı eşik** (hücre başına ikili nokta, tonun yoğunluğu nokta büyüklüğü). Bizim 32x32 sprite için mozaik hattı daha dürüst: 4x4 → 8x8 → 16x16 → 32x32 hücre.
- Adım sayacının zaman çizelgesi (`Step n/30`, ~50 ms ya da ~117 ms) bağımsız bir sayaç, tuval ona göre seviye seçiyor (çıkarım).

## Kapatılan eski boşluklar (paid-recreate.md)

- 3a: adım sayısı (36 değil 30), adım süresi (60 ms değil ~117 ms), toplam (2.2 s değil ~3.4 s), `New seed` ile yeniden oynatma, dither hücre seviyeleri sayısal ölçüldü.
- 3b: adım sayacı değerleri (0..29), ~50 ms adım, ~1.65 s toplam, hücre boyutları (26 → 3 px, ~11 seviye), küçük resimlerin kademeli dolması.
- Açık: imagegen tuvalinin 2D/WebGL ayrımı doğrulanmadı.
