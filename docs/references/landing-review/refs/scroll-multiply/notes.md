# scroll-multiply: tek kart 12 karta çoğalıp ızgaraya yayılıyor (davranış referansı)

Kapalı kaynaklı şablon, yalnızca davranış referansı. Kod kopyalanmadı. Önceki not: [paid-recreate.md 8](../../paid-recreate.md#8-reactbits-pro-imageworks-tek-render-varyant-ızgarasına-çoğalıyor).

- Kaynak: <https://rbp-imageworks-template.vercel.app/> (Lenis yumuşak kaydırma, `html.lenis`).
- Tetik: **kaydırma** (scrub). Zaman değil, kaydırma konumu belirliyor.
- Dosyalar: `01-start.webp` (scrollY 3800), `02-mid.webp` (scrollY 4350, yayılma ortası), `03-end.webp` (scrollY 6400, seçili kart büyümüş), `sequence.webp` (12 kare, **etiket = scrollY px ve sahne ilerlemesi**, ms değil), `clip.webm` (6 s: sabit hızla tekerlek kaydırma ~470 px/s, 3700 → ~6700).
- Kırpma: sabitlenmiş sahne = tüm görünüm (1440x900).

## Yöntem

- Kaydırma `window.scrollTo(0, y)` ile 150 px adımlarla (3600 → 6900), her adımda 900 ms bekleyip (Lenis oturması için) sahne içindeki 12 kartın `getBoundingClientRect()` ve türetilmiş opaklıkları ölçüldü. Kare dizisi 12 seçili konumdan. Video için gerçek `mouse.wheel` (16 px / 30 ms ≈ 530 px/s) kullanıldı (Lenis wheel girdisini yumuşatıyor).

## Sahne yapısı (DOM / CSS ölçümü)

- İki **`position: sticky; top: 0; height: 100svh`** sahne: birincisi sayfa y=900'de, ebeveyn yüksekliği 2880 px ("istem kelime kelime koyulaşıyor + görüntü büyüyor"), ikincisi **y=3780'de, ebeveyn 3780 px** (bu bileşen: çoğaltma ve seçme). Sabitlenme aralığı 3780 → ~6660 (sahne üstü 0'da kalıyor), yani **~2880 px = 3.2 viewport** sabit sahne. Sayfa yüksekliği 14 648 px.
- Sahnede 12 `<img>` kart (329x198, en-boy ~1.66:1, hafif yuvarlak köşe), hepsi aynı elemanlar (DOM kopyası yok, hepsi baştan var, konumları dönüşüyor). `getAnimations()`: 8-12 animasyon (arka plan/ikon, çoğaltmayla ilgisiz), kartların kendisi CSS animasyonlu **değil**, `transition: all` ve `transform: none` üst elemanda, yani konum/ölçek **JS ile kaydırma ilerlemesinden hesaplanıp doğrudan stile yazılıyor** (çıkarım, `transform`/`left,top` ölçüldü, ilerleme fonksiyonu görülmedi).
- GSAP/ScrollTrigger tespit edilmedi (önceki not), Lenis var. Büyük olasılıkla `useScroll`/`useTransform` türü bir kaydırma ilerleme kancası (çıkarım).

## Kaydırma aralıkları ve ölçülen değerler

Sahne ilerlemesi p = (scrollY − 3780) / 2880. Ölçülen kart 0 (sol üst) ve kart 11 (sağ alt) konumu (x,y):

| scrollY | Kart 0 | Kart 11 | Not |
|---|---|---|---|
| 3600 | (556, 632) | (556, 632) | sahne henüz sabitlenmedi (üstte 180 px), tek kart, opaklık ~0.17 (giriş) |
| 3750-4050 | (556, 452) | (556, 452) | **tek kart, ekran ortası**, opaklık 1'e çıkıyor (3800'de 0.17, 4050'de 1) |
| 4200 | (438, 403) | (671, 499) | yayılma başlıyor: 12 kart merkezden ayrılıyor, ilk başta üst üste, farklı renk tonlu (As briefed, Cooler, Softer...) |
| 4350 | (196, 304) | (908, 596) | yayılmanın ~%70'i |
| 4500 | (83, 257) | (1019, 641) | ~%89 |
| 4650 | (39, 239) | (1062, 658) | ~%97 |
| **4800-4950** | **(24-26, 233)** | **(1075-1077, 664)** | **4x3 ızgara oturdu** (kart ~339x204, 3 satır, 4 sütun) |
| 4950-5550 | (24, 233) | (1077, 664) | **bekleme** (~600 px, sabit ızgara) |
| 5700 | (24, 233) | (1077, 665) | seçili kart büyümeye başlıyor, diğerleri opaklık 0.96 |
| 5850 | (27, 235) | (1080, 666) | seçili kart genişliği 517, diğerleri opaklık **0.75** ve küçülüyor (334 px) |
| 6000 | (31, 237) | (1084, 669) | seçili 827 px, diğerleri **0.32** |
| 6150 | (33, 239) | (1086, 670) | seçili 1007 px, diğerleri **0.07** |
| **6300-6600** | (34, 239) | (1087, 670) | seçili kart **1055 px** (ekranı dolduruyor), diğerleri **0** (görünmez), alt etiket `Kept: warmer, as the board suggested.` |
| 6750+ | üstten çıkıyor | | sahne çözülüyor, normal kaydırma |

- **Yayılma aralığı:** ~**4050 → ~4900 px** (≈850 px, ≈%29 sahne). Hareket **ease-out** (başta hızlı, sonda yavaş): 4200'de yolun %22'si, 4350'de %68, 4500'de %89, 4650'de %97, 4800'de %99.6 (kart 0 x: 556→24).
- **Kart sayısı: 12**, 4 sütun x 3 satır, her kart farklı renk tonu (etiketler: As briefed, Cooler, Softer, Darker, Muted, Warmer, Punchier, Faded, Mono, Brighter, Flatter, Deeper). Seçilen kart **6. (indeks 5)**, ızgarada ikinci satır ikinci sütun.
- Yayılma sırasında kartlar tek tek **üst üste binerek** dağılıyor (ızgara hücrelerine doğrusal yol), 4350 civarında örtüşmeler var. Kart rotasyonu gözlenmedi (eğik kart yok).
- **Seçme aralığı:** ~**5600 → ~6300 px** (≈700 px): seçili kart 339 → 1055 px (ease-out: 5700'de 338, 5850'de 517, 6000'de 827, 6150'de 1007, 6300'de 1054), diğer 11 kart aynı anda opaklık 1 → 0 (5700'de 0.96, 5850'de 0.75, 6000'de 0.32, 6150'de 0.07) ve **hafif küçülüyor** (339 → 319 px).
- Geri kaydırınca: ölçüm yönü yalnızca ileri, geri yön **ölçülmedi** (kaydırmaya bağlı olduğu için doğrudan tersine dönmesi beklenir, çıkarım).
- Üst başlık metni kaydırmayla değişiyor: `Ask for twelve, not one.` (çoğaltma sırasında), `Keep the one you'd pitch.` (ızgara oturunca/seçmede).

## Etkileşim

Kartlara hover/tıklama etkisi bu turda denenmedi. Lenis nedeniyle tekerlek kaydırma yumuşatılmış (gecikmeli), `window.scrollTo` ile atlama da sahneyi tutarlı gösteriyor.

## Uyarlama notu (çıkarım)

- Bizde kısa sabitleme (`end: "+=60%"` civarı), 12 yerine **4 varyant** (Pick at 32x32 ile tutarlı), yayılma ~%30'luk aralık, seçme ~%25. Dönme yok (referansta da yok). Konumlar tam piksele yuvarlanır.

## Kapatılan eski boşluklar

- Kaydırma aralıkları sayısal (yayılma ~850 px, bekleme ~650 px, seçme ~700 px, toplam sabit sahne 2880 px), kart hareketi eğrisi (ease-out) ve opaklık/ölçek değerleri.
- Açık: geri kaydırma, sahne 1'in (istem koyulaşma + ilk görüntü büyümesi) ayrıntılı ölçümü, hover/tıklama.
