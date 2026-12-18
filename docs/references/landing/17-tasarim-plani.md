# 17 · Landing tasarım planı (uygulamaya hazır)

Bu dosya GameArtCraft landing sayfasının eksiksiz tasarım planıdır. Yeni bir thread bu dosyayı okuyarak sayfayı sıfırdan kurabilmeli. Hangi bileşenlerin neden seçildiği [16-secim.md](16-secim.md) dosyasında, ham araştırma 01–15 dosyalarında ve [landing-review/](../landing-review/) klasöründe.

Plan, `apps/web` boşken başlamak üzere yazıldı: önceki landing kodu ve asset'ler kaldırıldı. Gereken asset listesi §9'da.

## İçindekiler

1. [Amaç ve Awwwards mantığı](#1-amaç-ve-awwwards-mantığı)
2. [Kesin kurallar](#2-kesin-kurallar)
3. [Tasarım sistemi](#3-tasarım-sistemi)
4. [Hareket sistemi](#4-hareket-sistemi)
5. [Sayfa mimarisi](#5-sayfa-mimarisi)
6. [Bölüm bölüm tasarım](#6-bölüm-bölüm-tasarım)
7. [Global katmanlar](#7-global-katmanlar)
8. [Diğer sayfalar](#8-diğer-sayfalar)
9. [Asset listesi](#9-asset-listesi)
10. [Teknik mimari](#10-teknik-mimari)
11. [Erişilebilirlik ve performans bütçesi](#11-erişilebilirlik-ve-performans-bütçesi)
12. [Yapım sırası ve kabul ölçütleri](#12-yapım-sırası-ve-kabul-ölçütleri)
13. [Açık kararlar](#13-açık-kararlar)

## 1. Amaç ve Awwwards mantığı

**Amaç:** macOS için piksel oyun sanatı üreten ve düzenleyen GameArtCraft'ı, MVP 1'in gerçek özelliklerini canlı göstererek anlatmak ve "Download for macOS" tıklatmak. Hikâye ya da karakter yolculuğu yok; her bölüm tek bir özelliği gösterir.

Awwwards jürisi dört başlıkta puanlar. Bu plan her birine şöyle karşılık verir:

| Jüri başlığı | Ağırlık | Bu sayfada karşılığı |
| --- | --- | --- |
| Design | %40 | Tek görsel dil: gece-göl paleti, iki font, her yerde aynı kare piksel dokusu. Büyük Mitr başlıklar, küçük mono etiketler, çok boşluk. Kart ızgarası yok, her bölüm tam ekran bir sahne. |
| Usability | %30 | Her bölüm tek özellik, tek cümle, tek kanıt. Bölüm dizini ve yan adım göstergesi. Hareketi durdur düğmesi. Klavye ve dokunmatik eksiksiz. Hızlı ilk ekran (loader ≤ 2 s). |
| Creativity | %20 | Üç imza anı (§5): renk kutusunu sürükleyip mantarı kurtarmak, 1:1'den 16×'e tam sayı zoom, adayların bloklardan çözülmesi. Ürünün kendisi oyuncak. |
| Content | %10 | Gerçek dosyalarla gerçek davranış (PRD'ye dayalı). Abartı yok; simüle edilen yerde "Interactive example". |

Referans siteler ve alınan dersler ([12-awwwards-ve-ilham.md](12-awwwards-ve-ilham.md)):

| Site | Alınan ders | Nerede |
| --- | --- | --- |
| [Two26](https://two26.studio/) | Tek uzun pin, diğerleri kısa girişler | Pin yalnız 06 · True size |
| [Verdiqt](https://verdiqt.app/en) | Noktalardan toplanan loader, 000→100 sayaç, çapraz hücre silmesi | Loader |
| [Paradox](https://paradox-game.io) | 200–400 ms siyah vuruş | Loader başlangıcı |
| [ZUI_OS](https://zui.ooo/) | Boot log en ucuz inandırıcı loader | Loader |
| [Yogi Suria](https://ysuriadesign.co) | Dürüst sayaç gerçek yüklemeyi bekler | Loader sayacı |
| [Dumpling Delivery](https://dumplingdelivery.mailchimp.com/) | İlk kareden görünen Skip | Loader |
| [Chande Bootcamp](https://chandebootcamp.com) | Mozaik dither görsele çözülür | Loader çıkışı, aday çözülmesi |
| [Basement Chronicles](https://chronicles.basement.studio/) | Tek sabit dither dokusu sahneleri birleştirir | Hero çıkışı, bölüm geçişleri |
| [Indx](https://www.indx.co) | Görünür "Pause motion" | Nav |
| [Grail](https://grail-app.com/) | Takip eden Download | Nav |

Genel dersler (12 §8): loader dünyanın kendisi olmalı; loader'ın son karesi hero'nun ilk karesi; tek vurgu rengi + koyu + açık; mono mikro etiketler; pin ve scrub yalnız ürün işlevini adım adım gösteriyorsa; piksel netliği için `steps()` ve tam sayı snap; Canvas 2D + tek progress tween; three.js, SVG pikselleme filtresi ve uzun loader reddedildi.

## 2. Kesin kurallar

Kullanıcı kararları. İhlal hata sayılır.

| Konu | Kural |
| --- | --- |
| Dil | İngilizce metin. "Codex" ve "MMORPG" kelimeleri metinde geçmez. |
| Anlatım | Hikâye yok. Bölüm = özellik adı (mono etiket `NN / Name`) + büyük başlık + tek mono cümle + canlı kanıt. |
| Görüş açısı | Top-down 3/4 RPG sprite'ları. Sidescroller yok. Kurgu dünya yok, var olan bir oyunun kopyası yok. |
| Renk | §3.1 paleti. Turuncu yalnız aksiyon butonlarında. Nane = seçili/aktif. Mor yalnız sazlıkta. Az yeşil. Rastgele renkli küre ve glow yok. Palet sayfa kabuğuna uygulanır, ürün sanatı kendi rengini korur. |
| Yazı | Yalnız Mitr ve Atkinson Hyperlegible Mono (canvas yazıları dahil). Piksel display font yok. |
| Yasak desenler | Eğik kart, tek kenar şeridi, keycap, uygulama penceresi kopyası, ekran görüntüsü, imleç yanında yüzen önizleme, Flip galeri modalı, kart ızgarası, magicui tarzı jenerik kart. |
| Piksel | `image-rendering: pixelated`, tam sayı ölçek, nearest-neighbour, piksel değişimlerinde `steps()`. Sprite'ı büken ya da bulanıklaştıran efekt yok. |
| Doğruluk | Gösterilen her önce/sonra, ölçü ve PNG gerçek dosyadır. MVP'de olmayan davranış gösterilmez. "Parallel AI agents" ancak uygulamada eşzamanlılık kanıtlanırsa yazılır. |
| İndirme | `/downloads`: macOS aktif, "Windows · coming soon" sessiz metin. |
| Asset üretimi | Codex imagegen. PixelLab kullanılmaz. Kullanıcı istemedikçe yeni görsel üretilmez. |
| Kod | Ücretsiz kütüphane kodu alınabilir. Ücretli/kapalı bileşenler davranıştan yeniden yazılır. Yeni bağımlılık yok (GSAP dışında). |

## 3. Tasarım sistemi

### 3.1 Renk

Kaynak: Paper'daki "WHAT WILL YOU MAKE?" gece-göl tasarımı.

| Token | Değer | Kullanım |
| --- | --- | --- |
| `--night-0` | `#0B1E28` | Ana zemin |
| `--night-1` | `#0C2C3E` | Göl bandı 1, yükseltilmiş yüzey |
| `--night-2` | `#122D3D` | Göl bandı 2, karo zemini |
| `--night-3` | `#163D57` | Göl bandı 3, ayırıcı |
| `--coal-0` | `#141414` | Footer, HD paneli zemini |
| `--coal-1` | `#202021` | Prompt satırı, kontrol zemini |
| `--pale` | `#CDD6D1` | Metin, imleç izi |
| `--muted` | `#8A9A9F` | İkincil metin |
| `--mint` | `#7FE3C4` | Seçili, aktif, odak halkası |
| `--reed` | `#8E70E6` | Yalnız sazlık ve sahne detayı |
| `--action` | DS `--color-orange-500` (`#FF7B38`) | Yalnız aksiyon butonu |

Bölümler arası ritim: zemin `--night-0`; her bölümün altında üç ince yatay "göl bandı" (`night-1/2/3`, piksel adımlı, yumuşak geçişsiz). HD ve footer `--coal-0` ile ayrışır.

### 3.2 Tipografi

| Rol | Font | Boyut | Not |
| --- | --- | --- | --- |
| Bölüm başlığı | Mitr 500 | `clamp(40px, 5.6vw, 96px)`, satır 0.98, harf aralığı −0.02em | Tek ya da iki satır, `text-wrap: balance` |
| Hero başlığı | Mitr 500 | `clamp(40px, 5vw, 80px)` | Büyük sahnede küçük durur (Cofounder oranı) |
| Mono etiket | Atkinson Mono | 14 px, büyük harf, 0.08em | `01 / PICK`, nane |
| Mono gövde | Atkinson Mono | 15–18 px, satır 1.5, en çok 52ch | Bölümün tek cümlesi |
| Mono mikro | Atkinson Mono | 12–13 px | Dosya adı, ölçü, `Step n/30` |
| Dev sayaç | Atkinson Mono | `clamp(96px, 16vw, 240px)` | Yalnız loader |
| Footer wordmark | Mitr 600, kontur | `clamp(80px, 18vw, 320px)` | Dolgusuz, 1 px `--night-3` kontur |

### 3.3 Düzen

- Yatay kenar boşluğu `clamp(20px, 5vw, 80px)`. Bölüm üst boşluğu `clamp(80px, 11vh, 140px)`, alt `clamp(72px, 10vh, 120px)`.
- Her bölüm en az `100svh`. İçerik dikeyde ortalanır.
- 12 sütunlu düşünülür, ama görünür kart yok. Kanıt alanı genelde tam genişlik ya da başlığın yanında 7/5 bölünür.
- Piksel ölçeği: sprite 96 px; masaüstünde 2× (192 px), 1800 px üstü ve yüksek ekranda 3×. Mobilde sütun genişliğine sığan en büyük tam sayı ölçek.
- Kırılımlar: 390, 860, 1100, 1440, 1800.

### 3.4 Kontroller

- **Aksiyon butonu:** turuncu dolgu, `--coal-0` metin, Mitr 500 16 px, 8 px radius, 4 px alt gölge (koyu turuncu). Basınca 3 px aşağı çöker (press-button).
- **İkincil:** `--coal-1` zemin, `--pale` metin, 1 px `--night-3` kenar.
- **Odak:** 2 px nane outline, 6–8 px offset.
- **Native kontroller:** `input[type=radio|range]`, `button`. Görsel olarak saklanan input + etiket deseni.

### 3.5 Piksel dokusu

Sayfanın ortak dokusu 8 px ızgarada kare piksellerdir: imleç izi, dither geçişleri ve lattice göstergeleri aynı ızgarayı kullanır. Dither 4×4 Bayer matrisiyle yapılır.

## 4. Hareket sistemi

| Konu | Kural |
| --- | --- |
| Kütüphane | GSAP 3.15 + @gsap/react (`useGSAP`). Eklentiler: ScrollTrigger, SplitText, ScrambleText, Flip, Draggable, Inertia, MotionPath, Physics2D. Hepsi tek modülde kayıtlı. |
| Bölüm girişi | ScrollTrigger `once`, `start: "top 65%"`. Sıra: etiket ScrambleText (0.6 s) → başlık SplitText satır maskesi (`yPercent: 110 → 0`, 0.8 s, `power3.out`, stagger 0.08) → mono cümle (0.5 s, 12 px yukarı) → kanıt. |
| Piksel değişimi | Her zaman `steps(n)`. Opaklık geçişleri 3–4 basamak. Ara ölçek yok. |
| Pin | Sayfada tek pin: 06 · True size. Masaüstü (≥ 900 × 700) dışında pin yok. |
| Scroll'a bağlı | Pinsiz scrub serbest (hero çıkışı, HD maskesi). |
| Döngüler | Boşta ya da ekran dışında rAF yok. Sekme gizlenince durur. |
| Azaltılmış hareket | Her bölüm bitmiş hâliyle görünür, kontroller çalışır, pin yok, loader anında biter. |
| Durdur | Nav'daki "Pause motion" tüm GSAP zaman çizelgelerini (`gsap.globalTimeline.pause()`) ve canvas döngülerini durdurur, bitmiş kanıtları gösterir. |
| Etkileşim | Tüm animasyonlar kesilebilir; tıklama animasyon bitmesini beklemez. |

## 5. Sayfa mimarisi

| Sıra | Bölüm | Kimlik (`id`) | Özellik (MVP 1) | Pin | İmza |
| --- | --- | --- | --- | --- | --- |
| 0 | Loader | — | — | — | |
| 1 | Hero | `top` | Prompt → 4 aday | — | |
| 2 | 01 / Pick | `pick` | 32×32'de karşılaştır, seç | — | ★ çözülme |
| 3 | 02 / Edit | `edit` | Kelimelerle düzenle | — | |
| 4 | 03 / Pose | `pose` | Referanstan yeni poz | — | |
| 5 | 04 / Recolour | `recolour` | Ton eşleme, mantar korunur | — | ★ sürükle |
| 6 | 05 / Alpha | `alpha` | Alfa temizliği | — | |
| 7 | 06 / True size | `true-size` | Gerçek boyut, 64×64 export | ✓ | ★ zoom |
| 8 | 07 / HD | `hd` | HD görsel | — | |
| 9 | 08 / Jobs | `jobs` | Arka plan işleri, kısmi yeniden deneme | — | |
| 10 | 09 / Export | `export` | Asset galerisi, PNG | — | |
| 11 | 10 / Features | `features` | Bölüm dizini | — | |
| 12 | Download | `download` | CTA | — | |
| 13 | Footer | — | Sticky footer | — | |

## 6. Bölüm bölüm tasarım

Her bölüm için: düzen, içerik, etkileşim, hareket, referans ve kabul.

### 6.0 Loader

- **Süre:** tipik ≤ 2 s, tavan 2,5 s. Oturumda bir kez (`sessionStorage`). `#loader=off` atlar, `#loader=replay` tekrar oynatır. Azaltılmış harekette anında biter.
- **Kareler:**
  1. 0–250 ms tam siyah ([Paradox](https://paradox-game.io)).
  2. Sol üstte mono boot log satırları, her satır gerçek bir yükleme bitince düşer: `> GameArtCraft`, `> loading scene … ok`, `> loading 4 candidates … ok` ([ZUI_OS](https://zui.ooo/)).
  3. Ortada GameArtCraft logosu dağınık kare noktalardan Bayer dither'lı bir işarete toplanır, `--pale` ve `--mint` tonlarında ([Verdiqt](https://verdiqt.app/en), [dithered-logo](https://www.componentry.fun/docs/components/dithered-logo)).
  4. Sağ altta dev mono sayaç 000→100. Gerçek ilerlemeyi izler; asset'ler bitmeden 080'de bekler ([Yogi Suria](https://ysuriadesign.co)).
  5. Çıkış: logo noktaları dağılır, ekran 44 px hücrelik çapraz bir mozaikle hero sahnesine çözülür. Beyaza solma yok; loader'ın son karesi hero'nun ilk karesi.
- **Skip** ilk kareden sağ üstte görünür ([Dumpling](https://dumplingdelivery.mailchimp.com/)).
- **Kabul:** hızlı bağlantıda < 2 s; yavaşta sayaç 080'de durur; Skip her an çalışır; ikinci ziyarette loader yok.

### 6.1 Hero

- **Düzen:** tam ekran sahne (mevcut onaylı gece-göl görseli, ormanlık kıyı + ay ışıklı göl, 16:9 kapla). Sol altta metin bloğu, Cofounder oranında: büyük sahnede küçük başlık.
- **İçerik:**
  - Başlık: "Game art from a prompt."
  - Mono cümle: "Describe a sprite. Get four candidates. Keep the one that works."
  - Turuncu "Download for macOS" (`/downloads`).
  - Ortada açık kıyı alanında prompt satırı ve 4 aday noktası.
- **Etkileşim ve hareket:**
  - Loader biterken başlık SplitText ile açılır, prompt kendini yazar ("A hooded archer in a red cloak with a longbow, top-down RPG sprite"), "Generate 4 candidates" bir kez tetiklenir (ziyaretçi müdahale ederse durur).
  - Dört okçu kıyıya kaba bloklardan / Bayer dither'dan çözülerek iner ([Dither Reveal](https://kokonutui.pro/docs/components/heroes#dither-reveal-hero), [dither-upload](https://www.uicapsule.com/ui/dither-upload)). Magenta "missing texture" yok.
  - Sahne imleçle en çok 12 px, tam sayıya yuvarlanmış paralaksla kayar ([pixel-art-night](https://www.originkit.dev/components/pixel-art-night) tekniği).
  - Seyrek nane ateş böcekleri, Canvas 2D ([Drizzle Pixel Rain](https://vibrant.design/feed/jbx8hwb-drizzle-pixel-rain-landing) fikri, çok seyrek).
  - **Çıkış:** hero yukarı kayarken sahne, pinsiz scrub ile Bayer dither basamaklarında `--night-0`'a erir ([shader-on-scroll](https://demos.gsap.com/demo/shader-on-scroll) fikri, Canvas 2D).
- **Kabul:** JS olmadan başlık, aday görselleri ve Download okunur; aday seçimi 01 / Pick ile aynı değeri paylaşır.

### 6.2 01 / Pick — "Judge it at the size you ship."

- **Mono cümle:** "Every candidate sits beside its 32×32 version at 1:1. Pick the one that still reads."
- **Düzen:** başlık üstte (tek satır, geniş). Altında 4 sütun. Her sütunda:
  - aday 96 px, tam sayı ölçekte;
  - altında 32×32 hali 1:1 (32 px) ve 4× (128 px);
  - mono ad ve `32×32 · 1:1 and 4×`.

  Bölüm altında göl bantları.
- **Hareket:** girişte adaylar sırayla (0.18 s arayla) 32 → 1 px blok boyutlarında, `steps(9)` ile yaklaşık 1,5 s'de nete çözülür. `Step n/30` sayacı gelir, sonra söner. 32×32 halleri `steps(3)` ile belirir ([Image Generation Card](https://kokonutui.pro/preview/ai/image-generation-card) yeniden yazımı).
- **Etkileşim:** native radio grubu (tıklama, dokunma, ok tuşları). Seçilenin 1:1 hâlinin çevresine el çizimi nane daire 0.5 s'de çizilir ([Contact Sheet](https://kokonutui.com/docs/media/contact-sheet)). Seçilmeyenler %60 opaklık.
- **Gözlem:** mevcut dört okçudan Pocket 32×32'de okunur; Moss ve Briar dağılır. Bölümün kanıtı bu.
- **Kabul:** seçim hero ile senkron; azaltılmış harekette net görüntü ve sabit daire.

### 6.3 02 / Edit — "Change it by saying so."

- **Mono cümle:** "Type the change. Only those pixels move."
- **Düzen:** solda talimat satırı (`--coal-1` prompt satırı) ve önce/sonra düğmeleri. Sağda okçu 3× ve değişen bölgenin 8× kesiti.
- **İçerik:** "Give the archer a blue hood". "blue" kelimesi bir kez nane vurgulanır ([rewrite-diff](https://reactbits.dev/micro/rewrite-diff)). Okçu → mavi başlıklı hali (alfa birebir aynı; değişen piksel sayısı okçuya göre 94–756).
- **Hareket:** değişen pikseller (`changedPixels`) tam okçuda ve kesitte aynı anda bir kez nane yanar, sonra yeni renge oturur (`steps(4)`).
- **Kabul:** Before/After düğmeleri klavyeyle çalışır; değişen piksel dışında hiçbir piksel değişmez.

### 6.4 03 / Pose — "Same character, new pose."

- **Mono cümle:** "Give a reference, ask for a pose, keep both."
- **Düzen:** solda "Reference" etiketli okçu, sağda "Draw the bow." sonucu (nişan alan okçu) ve `archer-<key>-aim.png · new asset` etiketi.
- **Hareket:** sonuç girişte 1-bit Bayer dither'dan tam renge çözülür (~1 s) ([dither-upload](https://www.uicapsule.com/ui/dither-upload)). Replay düğmesi.
- **Kabul:** referans her an görünür; sonuç ayrı asset olarak etiketli.

### 6.5 04 / Recolour — "Swap colours. Keep the cork." ★

- **Mono cümle:** "Map tones locally. No AI job. Works offline."
- **Düzen:** ortada iksir (48 px kaynak, 6× ölçek). Solda üç kırmızı ton kutusu, sağda üç mavi hedef kutu. Altında "Keep the cork" ve Before/After.
- **Etkileşim (PRD birebir):**
  - Ziyaretçi kırmızı kutuyu maviye sürükler (Draggable) ya da tıklar ([Collection Feature](https://kokonutui.pro/preview/feature/collection-feature): 200 ms ease-out dolgu).
  - İksir anında değişir.
  - Aynı tonu taşıyan mantar pikselleri de seçilir ve nane hücre çerçevesiyle görünür.
  - "Keep the cork" mantarı serbest bırakır, mantar eski rengine döner ([refine-frame](https://reactbits.dev/micro/refine-frame) yalnız mantar kesitinde).
- **Doğrulama:** üç eşleme yapılıp mantar serbest bırakılınca canvas, mavi iksir PNG'sine piksel piksel eşit olmalı (ölçülen fark: 318 piksel, x 12–34, y 26–42, yalnız üç ton, alfa değişmez).
- **Kabul:** her aksiyon düğmeyle de yapılabilir; azaltılmış harekette sürükleme yerine tıklama yeterli.

### 6.6 05 / Alpha — "Clean edges. Nothing lost."

- **Mono cümle:** "Raise the threshold to clear the halo. Pull it back and the detail returns."
- **Düzen:** solda temizlenmemiş kaynak (`#163D57` zeminli, 2 px haleli okçu). Sağda sonuç iki zeminde yan yana: damalı ve kömür. Altta "Threshold" range ve mono okuma `bowstring: kept / lost`.
- **Etkileşim (PRD):** eşik yükselince hale gider; fazla yükselince ince yay ipi kaybolur; geri çekince temizlik kaynaktan yeniden uygulanır ve ip geri gelir.
- **Hareket:** silinen piksellerden en çok 60 tanesi Physics2D ile düşer ([Disintegrating Gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) yeniden yazımı, Canvas 2D). Azaltılmış harekette düşme yok.
- **Kabul:** okuma gerçek piksellerden hesaplanır; sürgü klavyeyle çalışır.

### 6.7 06 / True size — "Pixel-perfect at 1:1." ★ (tek pin)

- **Mono cümle:** "Check the real 32×32 at 1:1, then export a clean 64×64."
- **Pinli scrub (masaüstü):**
  1. Gerçek 32×32 tam 32 CSS px.
  2. Scroll'la 1× → 2× → 4× → 8× → 16× tam sayı adımları (ara ölçek yok, snap).
  3. 8×'ten itibaren piksel ızgara çizgileri.
  4. Zoom alanında [crosshair](https://reactbits.dev/animations/crosshair) `x 0–31 · y 0–31` okur (Pixel Trail burada kapalı).
  5. Sonda [split-flap](https://reactbits.dev/text-animations/split-flap-text) `32×32 → 64×64` döner; 64×64 export (her kaynak pikseli 2×2 blok) 1:1 yanında görünür.
- **Aksiyonlar:** "Download 32×32 PNG" ve "Download 64×64 PNG", gerçek dosya (canvas.toBlob).
- **Mobil ve azaltılmış hareket:** pin yok, adımlar statik bir sıra.
- **Kabul:** her adım tam sayı ölçek; indirilen PNG'ler 32×32 ve 64×64, saydam.

### 6.8 07 / HD — "Need a splash? Ask for HD."

- **Mono cümle:** "A separate image type, 1024×1024 — not an upscale of the sprite."
- **Düzen:** `--coal-0` zemin. Küçük 96 px sprite solda. HD illüstrasyon geniş alanda.
- **Hareket:** pinsiz scrub; HD, hücre ızgaralı basamaklı maskeyle neredeyse tam genişliğe açılır ([scrubbed-bento-gallery](https://demos.gsap.com/demo/scrubbed-bento-gallery) kompozisyonu).
- **Performans:** HD yalnız bölüm yaklaşınca, WebP/AVIF, `decoding="async"`.

### 6.9 08 / Jobs — "Keep working while jobs run."

- **Mono cümle:** "Jobs run in the background. If one candidate fails, only that one runs again."
- **Düzen:** solda iş düğümü `1 job · 4 candidates`; sağa 4 SVG dal; dalların ucunda gerçek küçük resimler ([Fleet](https://fleet-template-omega.vercel.app/) yerleşimi).
- **Hareket:**
  - Dallar stroke-dashoffset ile çizilir.
  - Her dalda 3×3 [lattice-loader](https://reactbits.dev/micro/lattice-loader) dalgası.
  - Dallar farklı anlarda biter (1,5–4 s).
  - Dal 3 "failed · retrying" der (soluk kırmızı metin, glow yok), yalnız o yeniden çalışıp tamamlanır.
- **Aksiyonlar:** Replay, Show results.
- **Kabul:** metinde "parallel AI agents" yok (kanıt gelene dek).

### 6.10 09 / Export — "Every asset, ready as PNG."

- **Mono cümle:** "Browse what you made. Every file is a clean, transparent PNG."
- **Düzen:** sonlu, düz ızgara: önce 4 okçu, sonra 18 piksel asset; 2 HD ayrı satırda. Seçili asset için export paneli: dosya adı, ölçü, saydamlık (gerçek alfa) ve turuncu "Download sample PNG".
- **Hareket:**
  - Girişte okçular Flip ile ilk satıra yerleşir (tam piksel kayma; ölçek ve dönme yok).
  - İsteğe bağlı sürükleyerek gezinme ([draggable-grid](https://www.originkit.dev/components/draggable-grid?preset=base) ya da GSAP Draggable + Inertia, tam piksele snap).
- **Kabul:** dikey sayfa kaydırması, ok tuşları ve dokunarak seçme bozulmaz.

### 6.11 10 / Features — bölüm dizini

- **Düzen:** solda dokuz sekme (Pick, Edit, Pose, Recolour, Alpha, True size, HD, Jobs, Export). Sağda sabit önizleme kutusu ve tek satır açıklama ([vertical-tabs](https://uselayouts.com/docs/components/vertical-tabs), arka yığın kart yok).
- **Hareket:** yaklaşık 6 s'de bir otomatik ilerler, ince ilerleme çizgisi dolar. Üzerine gelince ya da odaklanınca durur, kullanıcı etkileşiminden sonra kapanır ([Quartz expandable-features](https://tailark.com/blocks/quartz/expandable-features)). Azaltılmış harekette otomatik ilerleme yok.
- **Aksiyon:** her sekmede "Go to section".

### 6.12 Download — "Make your game art."

- **Düzen:** ortalanmış büyük başlık, tek turuncu "Download for macOS", altında "Apple silicon · Windows coming soon".
- **Buton katmanları:**
  - [magnetic-button](https://demos.gsap.com/demo/magnetic-button-overwrite-modes): en çok birkaç px, tıklama alanı sabit.
  - [Pixel Ripple](https://vibrant.design/feed/l3nu9hy-pixel-ripple-button): hover'da buton içinde tek dalga.
  - [press-button](https://grootstudio.dev/components/press-button) çökmesi.
- **Arka plan:** bandın altında [8-bit piksel ateş](https://rbp-8-bit-template.vercel.app/), soğuk renklerde (`night-3 → mint`; turuncu yalnız butonda). Yalnız görünürken çalışır.

### 6.13 Footer (Sticky Footer)

- **Davranış:** sayfa yukarı kalkar, altındaki sabit footer açılır ([Sticky Footer](https://www.fancycomponents.dev/docs/components/blocks/sticky-footer); clip-path sarmalayıcı + fixed footer).
- **İçerik:**
  - Dev kontur "GameArtCraft" wordmark.
  - İçinde imleç yaklaşınca dağılıp toplanan [dithered-logo](https://www.componentry.fun/docs/components/dithered-logo).
  - Linkler: Download, Features, `/downloads`.
  - "Pause motion".
  - © yılı.
- **Zemin:** bir kez düşüp yerleşen piksel taşlar ([footer-02](https://www.originkit.dev/sections/footer-02) Tetris fikri; kömür ve gece mavisi, yeşilsiz).
- **Kabul:** küçük ekranda ve yakınlaştırmada linkler normal akışta erişilebilir.

## 7. Global katmanlar

| Katman | Tasarım |
| --- | --- |
| Nav | Sol marka, sağ "Download" (turuncu alt çizgi) ve "Pause motion". [directionally-aware-header](https://demos.gsap.com/demo/directionally-aware-header): aşağı kaydırınca saklanır, yukarıda döner. Klavye odağında ve menü açıkken saklanmaz. |
| Pixel Trail imleç | Tek Canvas 2D katman, pointer geçirgen. 8 px aralık, 7 px kare, `--pale`, ~320 ms, 4 basamakta şeffafa söner. En çok 12 hücre, karede en çok 4 yeni örnek. Sanat, kontrol, link, metin ve oyun üstünde kapalı. Scroll ve sekme değişiminde temizlenir. Dokunmatik ve azaltılmış harekette yok ([pixel-trail](https://reactbits.dev/animations/pixel-trail)). |
| Yan adım göstergesi | ≥ 1100 px'te solda dokuz özellik adı, mono küçük. Görünürdeki bölüm nane; tıklayınca gider. Hero'dayken gizli, Download'dan önce çekilir ([lateral-pin-indicator](https://demos.gsap.com/demo/lateral-pin-indicator)). |
| Bölüm etiketleri | `NN / Name`, ScrambleText ile bir kez çözülür, sabit genişlik. |

## 8. Diğer sayfalar

| Sayfa | Tasarım |
| --- | --- |
| `/downloads` | macOS indirme (Apple silicon), sürüm notu linki, "Windows · coming soon". Arka planda [pixel-art-night](https://www.originkit.dev/components/pixel-art-night) tekniğiyle gece sahnesi ve seyrek piksel yağmuru (isteğe bağlı). Düzen ilhamı [OriginKit /app](https://www.originkit.dev/app) (turuncu gradyan ve yüzen pencere hariç). |
| 404 | [snake-404](https://www.originkit.dev/components/snake-404?preset=base), paletimize çevrilir. Otomatik oynamaz, hemen görünen "Back home", klavye ve dokunma kontrolü. |

## 9. Asset listesi

Önceki tur asset'leri kaldırıldı. Kullanıcı istemedikçe yeni görsel üretilmez; gerekirse Codex imagegen ile üretilir.

| Asset | Ölçü | Bölüm | Durum |
| --- | --- | --- | --- |
| Gece-göl sahnesi `scene.png` | 2560×1440 | Hero | Onaylı görsel; yeniden eklenmeli |
| 4 okçu (moss, pocket, ink, briar) | 96×96 RGBA | Hero, Pick, Edit, Pose, True size, Export | Yeniden eklenmeli |
| Okçu `-aim` (nişan) | 96×96 | Pose | Yeniden eklenmeli |
| Okçu `-hd` | 1024×1024 (WebP/AVIF) | HD | Yeniden eklenmeli |
| Okçu `-edit` ("blue hood", alfa aynı) | 96×96 | Edit | Yeniden üretilmeli |
| Kırmızı ve mavi iksir | 48×48 | Recolour | Yeniden eklenmeli |
| Temizlenmemiş okçu (#163D57 zemin, 2 px hale) | 96×96 | Alpha | Yeniden üretilmeli |
| 20 alan asset'i (7 karakter, 9 eşya, 2 nesne, 2 HD) + manifest | 96/48/1024 | Export | Yeniden eklenmeli |
| GameArtCraft logosu | SVG | Loader, footer | DS'de var |
| OG görseli | 1200×630 | Paylaşım | Üretilmeli |

Not: Bu oturumdaki kopyalar geçici bir yedekte duruyor. Yeni thread başlamadan kalıcı bir yere alınmazlarsa yeniden üretilmeleri gerekir.

## 10. Teknik mimari

| Konu | Karar |
| --- | --- |
| Çatı | TanStack Start, `/` ve `/downloads` ön üretim (Tech Stack: Landing hareketi). |
| Dosya yapısı | `apps/web/src/features/product/`: `landing-content.ts` (metin ve asset yolları), `lib/gsap.ts` (eklenti kaydı), `lib/pixel-ops.ts` (loadImageData, paint, downscaleMajority, changedPixels, pixelateBlocks, ditherMix, thinPixels, paletteOf), `ui/landing.css` (tokenlar), `ui/views/` (loader, hero, nav, trail), `ui/views/sections/<bölüm>.tsx + .css`. |
| Durum | Tek paylaşılan değer: seçilen aday (`archer`), `LandingPage` içinde. Başka global durum yok. |
| Çizim | Canvas 2D. WebGL yok (hedef sıfır bağlam). three/ogl/motion yok. |
| OriginKit | Ücretli CLI (günde 3 ücretsiz indirme; `--dry-run` da hak harcar). Doğrudan projeye kurmak global CSS'e font ve tema ekler; bu yüzden ayrı bir klasöre indirilip yalnız gereken kod alınır. Gerekenler: snake-404, draggable-grid, footer-02. |
| Lint | oxlint type-aware: karmaşıklık ≤ 20, bitwise yok, iç içe ternary yok, consistent-return, promise-function-async, a11y kuralları (rol yerine native input). |

## 11. Erişilebilirlik ve performans bütçesi

| Konu | Hedef |
| --- | --- |
| LCP | < 2,5 s. Hero metni ve Download loader'ı beklemez. |
| Bayt | İlk yük < 1 MB görsel. HD'ler tembel ve sıkıştırılmış. Oyun kodu (404) tembel. |
| WebGL | 0 bağlam. |
| Pin | 1 (yalnız masaüstü). |
| Döngüler | Boşta ve ekran dışında 0 rAF. |
| Klavye | Her etkileşim düğme, radio ya da range ile. Görünür nane odak halkası. |
| Hareket | `prefers-reduced-motion` ve "Pause motion" ile sayfa tamamen statik ve eksiksiz. |
| JS'siz | Başlıklar, metinler, asset'ler ve Download okunur. |

## 12. Yapım sırası ve kabul ölçütleri

1. Tokenlar, fontlar, `lib/gsap.ts`, `lib/pixel-ops.ts`, asset'lerin geri gelmesi.
2. Hero (prompt → 4 aday) ve 01 / Pick. İlk prototip: kullanıcı kaliteyi burada onaylar.
3. Loader.
4. İmza bölümleri: 04 / Recolour ve 06 / True size.
5. 02 Edit, 03 Pose, 05 Alpha, 07 HD.
6. 08 Jobs, 09 Export, 10 Features.
7. Download, footer, nav, Pixel Trail, yan gösterge, "Pause motion".
8. `/downloads` ve 404.
9. Cila: geçişler, mobil, azaltılmış hareket, performans.

**Her adımda kabul:**

- `bun run format`
- `bunx oxlint --type-aware -c oxlint.config.mjs apps/web` hatasız
- `cd apps/web && bunx tsc --noEmit && bunx vite build` (`/` ve `/downloads` ön üretilir)
- Playwright ile 1440×900 ve 390×844 ekran görüntüleri, animasyon ortası ve etkileşim sonrası. Konsol hatası yok.
- Azaltılmış hareket ekran görüntüsü
- Sonunda `bun run verify` ve `apps/web` a11y e2e testi

## 13. Açık kararlar

| Karar | Seçenekler | Öneri |
| --- | --- | --- |
| Okçuların kırmızı rengi | Mevcut kalsın / paletle uyumlu tonda yeniden üretilsin | Kullanıcıya sorulacak |
| "1 prompt → 20 varyant" | Yok / galeride "5 runs · 20 candidates" geçmişi | İsteğe bağlı; 16 ek okçu gerekir |
| Paralel iş iddiası | "Jobs run in the background" / "parallel" | Kanıt gelene dek ilki |
| Gerçek indirme linki | Yer tutucu / gerçek sürüm | Sürüm hazır olunca |
