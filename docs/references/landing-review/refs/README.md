# Ücretli bileşen davranış referansları (ekran görüntüsü, video, ölçüm)

Amaç: kapalı kaynaklı ücretli bileşenlerin davranışını sıfırdan yeniden kurmak için ölçülmüş referans. Hiçbir sitenin JS/CSS kaynağı kaydedilmedi veya kopyalanmadı, yalnızca ekran görüntüsü, video ve ölçüm var. Plan: [17-tasarim-plani.md §1.1](../../landing/17-tasarim-plani.md), önceki canlı notlar: [paid-recreate.md](../paid-recreate.md).

Yöntem: Playwright (Chromium headless, gerçek Chrome user agent, 1440x900, dsf 1). Sayaç/kare zamanlaması sayfa içinde `requestAnimationFrame` + `MutationObserver`/`getAnimations()` ile, ekran görüntüsü yakalama yükü olmadan ayrı çalıştırmada ölçüldü. Her klasörde `01-start/02-mid/03-end.webp`, `sequence.webp` (ms etiketli kare dizisi), `clip.webm` (≤6 s) ve `notes.md` var. Ölçülmeyen her şey ilgili notta "çıkarım" diye işaretli. WebGL bileşenlerinin kare hızı headless yazılımsal GL'de ölçülemedi, ayrı not edildi.

| Klasör | Bileşen / kaynak | Tetik | Süre | Adım / seviye | Kare hızı / hız | Notlar |
|---|---|---|---|---|---|---|
| [block-resolve](block-resolve/notes.md) | Kokonut Image Generation Card ([kaynak](https://kokonutui.pro/preview/ai/image-generation-card)) | `Generate` tıklaması | **~1.65 s** | **30 adım** (`Step 0..29/30`), hücre ~26 → 3 px, ~11 seviye | ~50-55 ms/adım | Mozaik ortalaması, küçük resimler kademeli doluyor |
| | Kokonut Dither Reveal Hero ([kaynak](https://kokonutui.pro/docs/components/heroes#dither-reveal-hero)) | yükleme / `New seed` | **~3.4 s** | **30 adım** (`step NN/30`, `done 30/30`), nokta aralığı 19 → 2 px (~10 seviye) | ~117 ms/adım | Önceki "36 adım, 2.2 s" yanlıştı |
| [job-lanes](job-lanes/notes.md) | Fleet şablonu ([kaynak](https://fleet-template-omega.vercel.app/)) | yükleme (otomatik), `Replay` | yazma 3.4 s + şeritler 4.3 → 16.1 s (**~16 s**) | 4 şerit, bitiş 9.6 / 10.4 / 14.6 / 16.1 s | yazma ~23 ms/karakter, şerit başlangıç aralığı 150 ms | Önceki "6 s" yanlıştı |
| | Kokonut Agent Flow Hero ([kaynak](https://kokonutui.pro/docs/components/heroes#agent-flow-hero)) | yükleme, kendiliğinden döngü (~9.2 s) | **~5.3 s** akış | 6 düğüm, fan-out 3 araç (+0.5 s gecikme), bitişler 3.4 / 3.7 / 4.0 s | nabız JS, çizgi doğrusal | Otomatik döngü yeni bulgu |
| [pixel-fire](pixel-fire/notes.md) | 8-bit şablonu alev CTA ([kaynak](https://rbp-8-bit-template.vercel.app/)) | bölüm görünür olunca, sürekli | sürekli (zaman uniform 0.4/s) | hücre **~9.5 px**, ~128x64 ızgara | **WebGL2**, render 60 fps, görsel değişim ~23/s düzensiz (sabit 8-12 fps **yok**) | Önceki "Canvas 2D / 8-12 fps" düzeltildi |
| [notched-button](notched-button/notes.md) | 8-bit şablonu çentikli düğme (aynı kaynak) | hover / press | geçiş **150 ms** | köşe 8x8 px, 4 px'lik 2 basamak | `cubic-bezier(0.4,0,0.2,1)` | Press'te değişiklik yok, kenar = iki katman |
| [pixel-disintegrate](pixel-disintegrate/notes.md) | Aceternity Disintegrating Gallery ([kaynak](https://ui.aceternity.com/interactions/disintegrating-gallery)) | boşta otomatik kayma + sürükleme | sürekli | 5 çizim/kare x 690 örnek (~23x30 karo), 308 px periyot | boşta **-40 px/s**, sürüklemede ~-210 px/s, bırakınca τ ~0.4 s | WebGL2 instanced |
| [swatch-fill](swatch-fill/notes.md) | Kokonut Collection Feature ([kaynak](https://kokonutui.pro/preview/feature/collection-feature)) | renk noktasına tıklama | **200 ms** | 3 dolgu katmanı (ana, gölge sabit, kontur) | `cubic-bezier(0,0,0.2,1)`, halka kayması ~100 ms | Metin anlık değişiyor |
| [auto-advance-tabs](auto-advance-tabs/notes.md) | Tailark expandable-features-2 ([kaynak](https://tailark.com/view/expandable-features-2?theme=dark)) | otomatik + tıklama | döngü **7.0 s**, geçiş **0.5 s** | 2 kart, grid 2fr/1fr takası | geçiş `cubic-bezier(0.4,0,0.2,1)`, ilerleme `linear` | Tıklama: anında, dolgu 0'dan; hover etkin kartta duraklatır |
| [scroll-multiply](scroll-multiply/notes.md) | Imageworks şablonu ([kaynak](https://rbp-imageworks-template.vercel.app/)) | kaydırma (scrub) | sabit sahne 2880 px | 1 → **12 kart** (4x3), yayılma ~4050-4900 px, seçme ~5600-6300 px | ease-out, Lenis yumuşatma | Bekleme ~650 px, seçili kart 339 → 1055 px |

## Kapanan boşluklar (özet)

- 8-bit alev hücre boyutu (~9.5 px) ve kare hızı (WebGL2, sürekli zaman, 8-12 fps yok), çentikli düğme hover/press (paid-recreate.md "İncelenemeyen").
- Tailark tıklama ve hover duraklatma (paid-recreate.md "İncelenemeyen").
- Düzeltilen eski rakamlar: Dither (30 adım, ~3.4 s), Fleet (~16 s toplam), alev bağlamı (WebGL2).

## Açık kalanlar

- WebGL bileşenlerinde (alev, Aceternity) gerçek donanım kare hızı ölçülemedi (headless yazılımsal GL).
- Imageworks'te geri kaydırma ve ilk sahne (istem koyulaşma + büyüme) ayrıntılı ölçülmedi.
- Agent Flow'da kenar rengi geçişi ve nabız noktası hareket eğrisi ölçülmedi.
- Video süreleri en fazla 6 s. Fleet videosu 2x hızlı oynatılmış (gerçek süre ~12 s), ayrıntı ilgili notta.
