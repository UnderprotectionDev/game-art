# swatch-fill: renk noktasına tıklayınca çizimin dolgusu geçiyor (davranış referansı)

Kapalı kaynaklı bileşen, yalnızca davranış referansı. Kod kopyalanmadı. Önceki not: [paid-recreate.md 4a](../../paid-recreate.md#4a-kokonut-collection-feature-renk-yolu-değişince-taslak-yeniden-boyanıyor).

- Kaynak: <https://kokonutui.pro/preview/feature/collection-feature>
- Tetik: kartın altındaki üç renk noktasından birine **tıklama** (test: ilk kartta `Camel` → ikinci nokta `Charcoal`). Beklemede hareket yok.
- Dosyalar: `01-start.webp` (tıklama öncesi), `02-mid.webp` (tıklama +93 ms, ara ton), `03-end.webp` (+700 ms sonrası), `sequence.webp` (12 kare, tıklama anından itibaren ms), `clip.webm` (4.2 s: üç tıklama art arda). Kırpma: tek kart (220x384).

## Ölçümler

- **Dolgu geçişi 200 ms**, `cubic-bezier(0, 0, 0.2, 1)` (ease-out), özellikler `fill` ve `stroke` (hesaplanan `transition: fill 0.2s ..., stroke 0.2s ...`, ölçüldü). Her `<path>` ayrı geçiş yapıyor.
- Ana dolgu rengi örneklemesi (her `requestAnimationFrame`'de `getComputedStyle().fill`, tıklama t=0): `rgb(180,138,95)` → 31 ms `148,117,87` → 57 ms `111,93,77` → 89 ms `88,78,70` → 123 ms `73,68,66` → 156 ms `64,63,64` → 190 ms `60,60,63` (hedef). Yani gerçek **renk interpolasyonu** (ara kahve-gri tonlar), ilk 60 ms'de değişimin ~%60'ı, ease-out'la uyumlu. Süre 200 ms'de bitiyor.
- 15 dolgulu `path`/şekil, **üç farklı dolgu**: ana renk (`rgb(180,138,95)` → yeni renk), gölge katmanı `rgba(0,0,0,0.14)` (**renkten bağımsız, değişmiyor**), çizgi/kontur `rgb(28,27,25)` (koyu çizgi). Yani şablon çizim tek, yalnızca ana dolgu (ve renk açılınca çizgilerin görünürlüğü, kontur koyu dolguda açık griye dönüyor) değişiyor.
- **Metin anında** değişiyor: ilk karede (t=11 ms) kod `AW26-014-CML` → `AW26-014-CHR` ve renk adı `Camel` → `Charcoal` zaten yeni, yani **geçişsiz, anlık** (fade yok).
- **Seçili halka kayıyor**: seçim halkası tek bir öğe, birinci noktadan ikinciye **yatayda kayıyor** (t=11 ms'de iki nokta arasında, ~60-93 ms'de oturuyor, yani ~100 ms). Her nokta kendi halkasını göstermiyor (çıkarım, kare görüntüsünden). Halka 2 px koyu çerçeve + boşluk (beyaz, ayrı katman).
- Her kartın 3 noktası ve ürüne özgü 3 renk adı (ilk kartta `Camel`, `Charcoal` ve koyu yeşil), kod son eki renge göre değişiyor (`CML` → `CHR`).
- Klavye/hover: noktalar `button` gibi davranıyor (rol/`aria` etiketi bu turda okunmadı), hover etkisi ölçülmedi.

## Uyarlama notu (çıkarım)

- Indeksli paletli sprite için aynı mantık: palet dizisi 200 ms'de ease-out lerp, **gölge/kontur ayrı katman** (renkten bağımsız), metin etiketi anında. Halka kayması ~100 ms, hızlı.
- Kare nokta (yuvarlak değil) ve nane halka bizim kimlikte.

## Kapatılan eski boşluk

- Önceki not geçiş süresini hesaplanan stilden okumuştu, bu turda **gerçek ara kare örneklemesiyle doğrulandı** (200 ms bitiş), katman ayrımı (gölge sabit), metnin anlık değişmesi ve halkanın kaymasını ekledi.
