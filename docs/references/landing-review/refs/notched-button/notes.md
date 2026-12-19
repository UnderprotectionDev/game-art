# notched-button: çentikli piksel köşe düğme (davranış referansı)

Kapalı kaynaklı şablon, yalnızca davranış referansı. Kod kopyalanmadı, ölçülen hesaplanmış değerler (computed style) yazıldı. Önceki not: [paid-recreate.md 7](../../paid-recreate.md#7-reactbits-pro-8-bit-şablonu-piksel-düğmeler-ve-piksel-alev-cta). Alev ayrı: [pixel-fire](../pixel-fire/notes.md).

- Kaynak: <https://rbp-8-bit-template.vercel.app/> (hero'daki `Start for free` ve `Watch the demo`; üst çubukta ve sayfa altında 40 px yüksekliğinde aynı düğmeler).
- Dosyalar: `01-start.webp` (boşta, 3x büyütülmüş), `02-mid.webp` (hover), `03-end.webp` (basılı), `sequence.webp` (5 durum: idle, hover Start, press Start, hover Watch, press Watch; 3x), `clip.webm` (5.7 s, hover/press sırası).
- Not: `.webp` görüntüler düğme kırpmasının **3x yakınlaştırılmış** (nearest neighbour) halidir, orijinal 366x68 px; çentik geometrisi görünsün diye.

## Geometri (ölçüldü)

- Düğme bir `<a>`; yüksekliği **48 px** (hero) ve **40 px** (üst çubuk/alt), yatay dolgu **28 px**, yazı 16 px (birincil 600, ikincil 500), yazı normal sans (pikselli font değil).
- Şekil `<a>` üzerindeki iç içe, `aria-hidden` mutlak konumlu `span` katmanlarının **`clip-path: polygon(...)`** değeriyle kesilmiş. Her köşede **8x8 px'lik iki kademeli basamak**: köşeden 8 px içeriden başlıyor, önce 4 px iniyor, sonra 4 px daha, yani 4 px'lik iki adım (üst/alt kenarın uçları 8 px kısalıyor, yan kenarların uçları 8 px kısalıyor, arada 4 px'lik basamak). Dört köşe simetrik, toplam 20 köşe noktalı poligon (çıkarım: aynı poligon hem dolgu hem kenar katmanı için tekrar kullanılıyor).
- Birincil (`Start for free`): tek katman, dolgu **#0A0A0A** (`bg-foreground`), yazı beyaz.
- İkincil (`Watch the demo`, `Book a demo`): **iki katman**: dış katman **#E5E5E5** (kenar rengi), onun içinde `inset: 1px` ile **#FFFFFF** iç dolgu, ikisi de aynı poligonla kesilmiş. Böylece 1 px'lik kenar basamaklı şekli **takip ediyor** (CSS `border` kullanılmıyor, çünkü `border` clip-path'te kesilir). Yazı #0A0A0A.
- `border-radius: 0`, `box-shadow: none`, `image-rendering` yok (CSS ölçekleme yok, geometri vektör).
- Köşeler **tam piksel**: 4 ve 8 px adımlar, ondalık yok, dolayısıyla `devicePixelRatio=1`'de net. Odak halkası kesilmiyor, çünkü `outline` dış `<a>`'da (clip-path'li span'lerin dışında).

## Durumlar ve zamanlama (ölçüldü)

| Durum | Birincil | İkincil |
|---|---|---|
| Boşta | dolgu `rgb(10,10,10)` | dış `rgb(229,229,229)`, iç `rgb(255,255,255)` |
| Hover | dolgu **%90 opaklık** (`oklab(0.145...)/0.9`, ekranda hafif açılıyor) | iç dolgu **#F5F5F5** (`bg-muted`), dış aynı |
| Basılı (`mousedown`) | hover ile **aynı**, ek stil yok | hover ile aynı |
| Klavye odağı | 2 px dolu mavi (**rgb(0,102,255)**) `outline`, `outline-offset: 2px` (düz dikdörtgen halka, çentiği izlemiyor) | aynı |

- **Geçiş süresi 150 ms**, `cubic-bezier(0.4, 0, 0.2, 1)` (Tailwind `transition-colors`), `color`, `background-color`, `border-color`, `outline-color`, `fill`, `stroke` özelliklerinde. Ölçülen hover örneklemesi (alfa): 20 ms 0.997 → 53 ms 0.954 → 87 ms 0.916 → 120 ms 0.903 → 153 ms 0.900 (150 ms'de bitiyor).
- **Basılı durumda hareket yok**: `transform` hesaplanan değeri `none`, yer değiştirme, ölçek, gölge değişimi yok. Yani "1 piksel aşağı basma" gibi bir geri bildirim bu şablonda **yok**.
- İmleç `pointer`; `select-none`.
- Hover'da yazı rengi değişmiyor.

## Etkileşim notları

- Klavye: normal `<a>` (Tab ile odaklanıyor, Enter etkinleştiriyor).
- Dokunma/pasif/devre dışı durum bu şablonda görülmedi.

## Uyarlama notu (çıkarım)

- Aynı çentik bizde `clip-path: polygon(...)` + iç içe iki katmanla (kenar + dolgu) yapılır, ya da 4 px adımlı `box-shadow` basamaklarıyla. Kenar çizgisi basamağı izlemeli, bu yüzden `border` yerine iki katman gerekiyor.
- Bizim turuncu eylem düğmesi için hover = renk tonu geçişi (150 ms), basılı için ayrıca 2 px aşağı basma eklenirse bu şablondan **farklı**, ekleyeceksek bilinçli ekleriz (referansta yok).

## Kapatılan eski boşluk

- "Hover/press davranışı belirsiz" → hover 150 ms renk geçişi, press'te değişiklik **yok**, odak halkası ölçüldü, çentik 8x8 / 4 px adım ölçüldü.
