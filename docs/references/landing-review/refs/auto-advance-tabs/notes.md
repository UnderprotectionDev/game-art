# auto-advance-tabs: ilerleme çizgili otomatik genişleyen iki kart (davranış referansı)

Ticari blok, yalnızca davranış referansı. Kod kopyalanmadı. Önceki not: [paid-recreate.md 12](../../paid-recreate.md#12-tailark-quartz-expandable-features) (önceki notta "tıklama ve hover duraklatma denenmedi" yazıyordu, bu turda kapandı).

- Kaynak: <https://tailark.com/view/expandable-features-2?theme=dark>
- Dosyalar: `01-start.webp`, `02-mid.webp` (genişleme geçişinin ortası), `03-end.webp`, `sequence.webp` (12 kare, ms etiketli, iki geçişi de içeriyor), `clip.webm` (5.6 s: yükleme, `y=560`'ta diğer karta tıklama, etkin karta hover ile duraklatma).
- Kırpma: bileşen bloğu (başlık hariç) 976x494.

## Yapı (DOM / CSS ölçümü)

- İki kart, bir **CSS grid** (`grid-template-columns` iki kolon). Etkin kart **2fr**, etkin olmayan **1fr** (ölçülen: 642.66 px / 321.34 px, boşluk 12 px, toplam 976 px).
- Genişleme **`grid-template-columns` geçişi**, `0.5s cubic-bezier(0.4, 0, 0.2, 1)` (md ve üstünde, hesaplanan stilden okundu). Yani flex-grow değil, grid kolon geçişi (önceki notta "flex-grow" yazıyordu, düzeltildi).
- Her kartın altında 1 px'lik çizgi (`bg-muted`, `h-px`) içinde **ilerleme dolgusu**: `expandProgress` adlı **CSS animasyonu, 7000 ms, linear**, `origin-left` ölçek/gradyan dolgusu (soldan sağa doluyor). `getAnimations()`'ta tek animasyon bu.
- Her kartın üstünde tüm kartı kaplayan `button` (`aria-label="extend ..."`, **`aria-expanded`** etkin olanda `true`, öbüründe `false`). Üst eleman `data-expanded` taşıyor. Yani etkin olmayan kart bir **düğme**, ama kartın üstünde görsel öğeler (harita iğnesi) varsa onlara tıklamak düğmeye ulaşmıyor.
- Etkin olmayan kartın açıklama metni %50 opaklık, etkin olanda tam (`not-in-data-[expanded=true]:opacity-50`).

## Otomatik ilerleme (ölçüldü, ekran görüntüsü almadan, `getAnimations().currentTime` + `getComputedStyle` ile)

- Dolgu **7.0 s**, bitince **aynı kareyi** etkin kartı değiştirip yeni kartın dolgusunu `0`'dan başlatıyor. Ardışık geçiş başlangıçları: **7.05 s → 14.10 s → 21.11 s** (yani **7.0 s döngü**, geçiş 0.5 s'lik grid geçişini içeriyor).
- **Geçiş süresi 500 ms**: kolon genişliği eğrisi (ms: px): 0:643 → 50:634 → 100:600 → 150:525 → 200:446 → 250:393 → 300:361 → 350:341 → 400:329 → 450:323 → 500:321. Yani **ease-in-out** (başta yavaş, ortada hızlı, sonda yavaş). 250 ms'de %78 tamamlanmış (ease-in-out'ta beklenen sıçrama).
- Yeni kartın dolgusu geçişle **eş zamanlı** 0'dan başlıyor (geçişin sonunu beklemiyor).
- Dolgu bittiğinde animasyon `finished` kalmıyor, aynı kare yeni dönüş başlıyor.
- Sonsuz döngü, iki kart sırayla (A → B → A → B...), 21 s boyunca 3 geçiş doğrulandı.

## Etkileşim (ölçüldü)

- **Tıklama (etkin olmayan karta):** hemen o kart etkin oluyor, geçiş 500 ms, **ilerleme dolgusu 0'dan 7 s yeniden başlıyor** (ölçüldü: tıklama t=3.05 s, dolgu 0'a düştü, sonraki otomatik geçiş t=10.06 s, yani tıklamadan sonra tam 7 s). Tıklama noktası düğmenin üzerinde olmalı: kartın üstündeki harita iğnesine (`y=400`) tıklayınca düğmeye ulaşmıyor, hiçbir şey olmuyor. Alt yazı/boş alana (`y=560`) tıklamak çalışıyor.
- **Etkin karta tıklama:** değişiklik yok (etkin kart zaten genişlemiş, dolgu devam ediyor).
- **Hover duraklatma (etkin kartın üstünde):** imleç etkin kartın üstüne gelince animasyon **`paused`** (`currentTime` donuyor: 2350 → 2350 → ... 5 s boyunca), imleç çıkınca **`running`** ve kaldığı yerden devam ediyor (3350 → 4350 → 5350 ...). Duraklama anlık (ilk örnekte).
- **Hover (etkin olmayan kartın üstünde):** duraklatma **yok**, dolgu aynı hızda sürüyor ve süre dolunca geçiş yapıyor. Geçişten sonra imleç artık etkin olan karta denk düşüyor ama **yeniden girmediği için** duraklamıyor (`mouseenter` mantığı, çıkarım: duraklatma `:hover` CSS'i değil olay tabanlı).
- Klavye: düğmeler gerçek `button`, ama Enter/Space ile **etkin olmayan** kartı seçme denenmedi (yalnızca zaten etkin olan düğmeye Enter basıldı, değişiklik yok). Odak halkası ölçülmedi.

## Uyarlama notu (çıkarım)

- Bizim sürüm: 4 öğe (Generate, Cleanup, Recolour, Export), her biri 7 s yerine ~4-5 s (daha kısa), ilerleme çizgisi `steps(...)` ile piksel adımlı, hover/odak duraklatma **etkin öğede** (bu referansta olduğu gibi), tıklamada dolgu sıfırdan.
- `prefers-reduced-motion`: otomatik tur kapalı, yalnızca tıklama.

## Kapatılan eski boşluklar

- Tıklama davranışı (anında geçiş, dolgu sıfırdan 7 s), hover duraklatma (yalnızca etkin kart, anlık, kaldığı yerden devam), otomatik süre 7.0 s ve geçiş 500 ms (eğri ölçüldü), grid kolon geçişi (flex-grow değil).
- Açık: mobil düzen (geçiş yalnızca md ve üstü, mobilde farklı davranış çıkarım), klavye odak halkası.
