# 17 · Landing tasarım planı (uygulamaya hazır)

Bu dosya GameArtCraft landing sayfasının eksiksiz tasarım planıdır. Yeni bir thread bu dosyayı okuyarak sayfayı sıfırdan kurabilmeli. Hangi bileşenlerin neden seçildiği [16-secim.md](16-secim.md) dosyasında, ham araştırma 01–15 dosyalarında ve [landing-review/](../landing-review/) klasöründe.

Plan, `apps/web` boşken başlamak üzere yazıldı: önceki landing kodu ve asset'ler kaldırıldı. Önceki görsel dil (gece-göl paleti, Mitr + Atkinson Mono, tam ekran göl bantları) bırakıldı. Yeni görsel yön §2'de Awwwards hedefiyle belirlenir. Gereken asset listesi §9'da.

## İçindekiler

1. [Amaç ve Awwwards mantığı](#1-amaç-ve-awwwards-mantığı)
2. [Tasarım yönü](#2-tasarım-yönü)
3. [Hareket sistemi](#3-hareket-sistemi)
4. [Sayfa mimarisi](#4-sayfa-mimarisi)
5. [Bölüm bölüm tasarım](#5-bölüm-bölüm-tasarım)
6. [Global katmanlar](#6-global-katmanlar)
7. [Diğer sayfalar](#7-diğer-sayfalar)
8. [Ücretli bileşenler (Paid Recreate)](#8-ücretli-bileşenler-paid-recreate)
9. [Asset listesi](#9-asset-listesi)
10. [Teknik mimari](#10-teknik-mimari)
11. [Erişilebilirlik ve performans bütçesi](#11-erişilebilirlik-ve-performans-bütçesi)
12. [Yapım sırası ve kabul ölçütleri](#12-yapım-sırası-ve-kabul-ölçütleri)
13. [Açık kararlar](#13-açık-kararlar)

## 1. Amaç ve Awwwards mantığı

**Amaç:** macOS için piksel oyun sanatı üreten ve düzenleyen GameArtCraft'ı, MVP 1'in gerçek özelliklerini canlı göstererek anlatmak ve "Download for macOS" tıklatmak. Hikâye ya da karakter yolculuğu yok; her bölüm tek bir özelliği gösterir. Metin İngilizce. Gösterilen her önce/sonra, ölçü ve PNG gerçek dosyadır; MVP'de olmayan davranış gösterilmez.

Awwwards jürisi dört başlıkta puanlar. Bu plan her birine şöyle karşılık verir:

| Jüri başlığı | Ağırlık | Bu sayfada karşılığı |
| --- | --- | --- |
| Design | %40 | §2'de seçilen tek görsel dil: tipografi, palet ve ortak piksel dokusu her bölümde aynı uygulanır. Loader'dan footer'a kesintisiz geçişler. Her bölüm tek bir sahne. |
| Usability | %30 | Her bölüm tek özellik, tek cümle, tek kanıt. Bölüm dizini ve yan adım göstergesi. Hareketi durdur düğmesi. Klavye ve dokunmatik eksiksiz. Hızlı ilk ekran (loader ≤ 2 s). |
| Creativity | %20 | Üç imza anı: renk kutusunu sürükleyip mantarı kurtarmak, 1:1'den 16×'e tam sayı zoom, adayların bloklardan çözülmesi. Ürünün kendisi oyuncak. |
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

Genel dersler (12 §8): loader dünyanın kendisi olmalı; loader'ın son karesi hero'nun ilk karesi; pin ve scrub yalnız ürün işlevini adım adım gösteriyorsa; piksel netliği için `steps()` ve tam sayı snap; Canvas 2D + tek progress tween; three.js, SVG pikselleme filtresi ve uzun loader reddedildi.

## 2. Tasarım yönü

Görsel dil yeniden tasarlanır. Hedef, Awwwards "Site of the Day" düzeyinde, piksel sanata özgü ve sayfanın baştan sona tek bir dünya gibi okunması. Aşağıdaki kararlar ilk prototipte (Loader → Hero → 01 / Pick) verilir ve kabul edilince bu bölüme token ve değer olarak yazılır.

| Karar | Tasarımın tanımlaması gereken | Nasıl seçilir |
| --- | --- | --- |
| Sanat yönü ve Hero görseli | Hero sahnesinin konusu, atmosferi ve kompozisyonu. Ürün sanatının (okçular, iksir) bu sahnede nasıl durduğu. | En az iki yön aynı Hero + Pick içeriğiyle masaüstü ve mobilde karşılaştırılır. Görsel Codex imagegen ile üretilir. |
| Tipografi | Display başlık fontu, metin ve etiket fontu, boyut ölçeği (bölüm başlığı, Hero başlığı, etiket, gövde, mikro, loader sayacı, footer wordmark). | Seçilen sanat yönüyle birlikte. Canvas üstündeki yazılar dahil aynı aileler. |
| Palet ve renk rolleri | Zemin, yüzey, metin, ikincil metin, seçili/aktif, aksiyon rolleri. | Ürün sanatı kendi renklerini korur; palet sayfa kabuğuna uygulanır. |
| Bölüm ritmi ve geçişler | Bölümlerin zemin değişimi, ayırıcılar, sahneden sahneye geçiş dokusu (dither, mozaik). | [Basement Chronicles](https://chronicles.basement.studio/) dersine göre tek ortak doku. |
| Düzen | Kenar boşlukları, bölüm yükseklikleri, grid, kırılımlar, sprite ölçek kuralı. | Sprite her zaman tam sayı ölçekte; masaüstü ve 390 px mobil birlikte doğrulanır. |
| Kontroller | Aksiyon butonu, ikincil buton, odak halkası, radio/range/düğme görünümleri. | Native kontroller üzerine stil; press-button çökmesi Download CTA'da kullanılır. |

## 3. Hareket sistemi

| Konu | Kural |
| --- | --- |
| Kütüphane | GSAP 3.15 + @gsap/react (`useGSAP`). Eklentiler: ScrollTrigger, SplitText, ScrambleText, Flip, Draggable, Inertia, MotionPath, Physics2D. Hepsi tek modülde kayıtlı. |
| Bölüm girişi | ScrollTrigger `once`, `start: "top 65%"`. Sıra: etiket ScrambleText (0.6 s) → başlık SplitText satır maskesi (`yPercent: 110 → 0`, 0.8 s, `power3.out`, stagger 0.08) → alt cümle (0.5 s, 12 px yukarı) → kanıt. |
| Piksel değişimi | Her zaman `steps(n)`. Opaklık geçişleri 3–4 basamak. Ara ölçek yok. Sprite'lar `image-rendering: pixelated`, tam sayı ölçek, nearest-neighbour. |
| Pin | Sayfada tek pin: 06 · True size. Masaüstü (≥ 900 × 700) dışında pin yok. |
| Scroll'a bağlı | Pinsiz scrub serbest (hero çıkışı, HD maskesi). |
| Döngüler | Boşta ya da ekran dışında rAF yok. Sekme gizlenince durur. |
| Azaltılmış hareket | Her bölüm bitmiş hâliyle görünür, kontroller çalışır, pin yok, loader anında biter. |
| Durdur | Nav'daki "Pause motion" tüm GSAP zaman çizelgelerini (`gsap.globalTimeline.pause()`) ve canvas döngülerini durdurur, bitmiş kanıtları gösterir. |
| Etkileşim | Tüm animasyonlar kesilebilir; tıklama animasyon bitmesini beklemez. |

## 4. Sayfa mimarisi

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

## 5. Bölüm bölüm tasarım

Her bölüm için: düzen, içerik, etkileşim, hareket, referans ve kabul. Renk, font ve zemin §2'deki yöne göre uygulanır.

### 5.0 Loader

- **Süre:** tipik ≤ 2 s, tavan 2,5 s. Oturumda bir kez (`sessionStorage`). `#loader=off` atlar, `#loader=replay` tekrar oynatır. Azaltılmış harekette anında biter.
- **Kareler:**
  1. 0–250 ms tam siyah ([Paradox](https://paradox-game.io)).
  2. Sol üstte boot log satırları, her satır gerçek bir yükleme bitince düşer: `> GameArtCraft`, `> loading scene … ok`, `> loading 4 candidates … ok` ([ZUI_OS](https://zui.ooo/)).
  3. Ortada GameArtCraft logosu dağınık kare noktalardan Bayer dither'lı bir işarete toplanır ([Verdiqt](https://verdiqt.app/en), [dithered-logo](https://www.componentry.fun/docs/components/dithered-logo)).
  4. Sağ altta büyük sayaç 000→100. Gerçek ilerlemeyi izler; asset'ler bitmeden 080'de bekler ([Yogi Suria](https://ysuriadesign.co)).
  5. Çıkış: logo noktaları dağılır, ekran 44 px hücrelik çapraz bir mozaikle hero sahnesine çözülür. Beyaza solma yok; loader'ın son karesi hero'nun ilk karesi.
- **Skip** ilk kareden sağ üstte görünür ([Dumpling](https://dumplingdelivery.mailchimp.com/)).
- **Kabul:** hızlı bağlantıda < 2 s; yavaşta sayaç 080'de durur; Skip her an çalışır; ikinci ziyarette loader yok.

### 5.1 Hero

- **Düzen:** tam ekran sahne; görsel §2'deki sanat yönüyle üretilir. Sol altta metin bloğu, [Cofounder](https://vibrant.design/website/80g9vjk-cofounder-s-hero-section) oranında: büyük sahnede küçük başlık.
- **İçerik:**
  - Başlık: "Game art from a prompt."
  - Alt cümle: "Describe a sprite. Get four candidates. Keep the one that works."
  - Ana aksiyon "Download for macOS" (`/downloads`).
  - Sahnenin açık alanında prompt satırı ve 4 aday noktası.
- **Etkileşim ve hareket:**
  - Loader biterken başlık SplitText ile açılır, prompt kendini yazar ("A hooded archer in a red cloak with a longbow, top-down RPG sprite"), "Generate 4 candidates" bir kez tetiklenir (ziyaretçi müdahale ederse durur).
  - Dört okçu sahneye kaba bloklardan / Bayer dither'dan çözülerek iner ([Agenta](https://template-agenta.vercel.app/), [Dither Reveal](https://kokonutui.pro/docs/components/heroes#dither-reveal-hero), [dither-upload](https://www.uicapsule.com/ui/dither-upload)). Magenta "missing texture" yok.
  - Sahne imleçle en çok 12 px, tam sayıya yuvarlanmış paralaksla kayar ([pixel-art-night](https://www.originkit.dev/components/pixel-art-night) tekniği).
  - Seyrek piksel parçacıkları, Canvas 2D ([Drizzle Pixel Rain](https://vibrant.design/feed/jbx8hwb-drizzle-pixel-rain-landing) fikri, çok seyrek).
  - **Çıkış:** hero yukarı kayarken sahne, pinsiz scrub ile Bayer dither basamaklarında sayfa zeminine erir ([shader-on-scroll](https://demos.gsap.com/demo/shader-on-scroll) fikri, Canvas 2D).
- **Kabul:** JS olmadan başlık, aday görselleri ve Download okunur; aday seçimi 01 / Pick ile aynı değeri paylaşır.

### 5.2 01 / Pick — "Judge it at the size you ship."

- **Alt cümle:** "Every candidate sits beside its 32×32 version at 1:1. Pick the one that still reads."
- **Düzen:** başlık üstte (tek satır, geniş). Altında 4 sütun. Her sütunda:
  - aday 96 px, tam sayı ölçekte;
  - altında 32×32 hali 1:1 (32 px) ve 4× (128 px);
  - aday adı ve `32×32 · 1:1 and 4×`.
- **Hareket:** girişte adaylar sırayla (0.18 s arayla) 32 → 1 px blok boyutlarında, `steps(9)` ile yaklaşık 1,5 s'de nete çözülür ([Diffusion Denoiser](https://interfaces.show/diffusion-denoiser/), [generative-grid](https://paceui.com/components/crafts/generative-grid)). `Step n/30` sayacı gelir, sonra söner. 32×32 halleri `steps(3)` ile belirir ([Image Generation Card](https://kokonutui.pro/preview/ai/image-generation-card) yeniden yazımı, §8).
- **Etkileşim:** native radio grubu (tıklama, dokunma, ok tuşları). Seçilenin 1:1 hâlinin çevresine el çizimi daire 0.5 s'de çizilir; 32×32'de okunmayan aday çizgiyle elenir ([Contact Sheet](https://kokonutui.com/docs/media/contact-sheet)). Seçilmeyenler %60 opaklık.
- **Gözlem:** mevcut dört okçudan Pocket 32×32'de okunur; Moss ve Briar dağılır. Bölümün kanıtı bu.
- **Kabul:** seçim hero ile senkron; azaltılmış harekette net görüntü ve sabit daire.

### 5.3 02 / Edit — "Change it by saying so."

- **Alt cümle:** "Type the change. Only those pixels move."
- **Düzen:** solda talimat satırı ve önce/sonra düğmeleri. Sağda okçu 3× ve değişen bölgenin 8× kesiti.
- **İçerik:** "Give the archer a blue hood". "blue" kelimesi bir kez vurgulanır ([rewrite-diff](https://reactbits.dev/micro/rewrite-diff)). Okçu → mavi başlıklı hali (alfa birebir aynı; değişen piksel sayısı okçuya göre 94–756).
- **Hareket:** değişen pikseller (`changedPixels`) tam okçuda ve kesitte aynı anda bir kez yanar, sonra yeni renge oturur (`steps(4)`).
- **Kabul:** Before/After düğmeleri klavyeyle çalışır; değişen piksel dışında hiçbir piksel değişmez.

### 5.4 03 / Pose — "Same character, new pose."

- **Alt cümle:** "Give a reference, ask for a pose, keep both."
- **Düzen:** solda "Reference" etiketli okçu, sağda "Draw the bow." sonucu (nişan alan okçu) ve `archer-<key>-aim.png · new asset` etiketi.
- **Hareket:** sonuç girişte 1-bit Bayer dither'dan tam renge çözülür (~1 s) ([dither-upload](https://www.uicapsule.com/ui/dither-upload)). Replay düğmesi.
- **Kabul:** referans her an görünür; sonuç ayrı asset olarak etiketli.

### 5.5 04 / Recolour — "Swap colours. Keep the cork." ★

- **Alt cümle:** "Map tones locally. No AI job. Works offline."
- **Düzen:** ortada iksir (48 px kaynak, 6× ölçek). Solda üç kırmızı ton kutusu, sağda üç mavi hedef kutu. Altında "Keep the cork" ve Before/After.
- **Etkileşim (PRD birebir):**
  - Ziyaretçi kırmızı kutuyu maviye sürükler (Draggable) ya da tıklar ([Collection Feature](https://kokonutui.pro/preview/feature/collection-feature): 200 ms ease-out dolgu, §8).
  - İksir anında değişir.
  - Aynı tonu taşıyan mantar pikselleri de seçilir ve hücre çerçevesiyle görünür.
  - "Keep the cork" mantarı serbest bırakır, mantar eski rengine döner ([refine-frame](https://reactbits.dev/micro/refine-frame) yalnız mantar kesitinde).
- **Doğrulama:** üç eşleme yapılıp mantar serbest bırakılınca canvas, mavi iksir PNG'sine piksel piksel eşit olmalı (ölçülen fark: 318 piksel, x 12–34, y 26–42, yalnız üç ton, alfa değişmez).
- **Kabul:** her aksiyon düğmeyle de yapılabilir; azaltılmış harekette sürükleme yerine tıklama yeterli.

### 5.6 05 / Alpha — "Clean edges. Nothing lost."

- **Alt cümle:** "Raise the threshold to clear the halo. Pull it back and the detail returns."
- **Düzen:** solda temizlenmemiş kaynak (renkli zeminli, 2 px haleli okçu). Sağda sonuç iki zeminde yan yana: damalı ve koyu düz zemin. Altta "Threshold" range ve okuma `bowstring: kept / lost`.
- **Etkileşim (PRD):** eşik yükselince hale gider; fazla yükselince ince yay ipi kaybolur; geri çekince temizlik kaynaktan yeniden uygulanır ve ip geri gelir.
- **Hareket:** silinen piksellerden en çok 60 tanesi Physics2D ile düşer ([Disintegrating Gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) yeniden yazımı, Canvas 2D, §8). Azaltılmış harekette düşme yok.
- **Kabul:** okuma gerçek piksellerden hesaplanır; sürgü klavyeyle çalışır.

### 5.7 06 / True size — "Pixel-perfect at 1:1." ★ (tek pin)

- **Alt cümle:** "Check the real 32×32 at 1:1, then export a clean 64×64."
- **Pinli scrub (masaüstü):**
  1. Gerçek 32×32 tam 32 CSS px.
  2. Scroll'la 1× → 2× → 4× → 8× → 16× tam sayı adımları (ara ölçek yok, snap).
  3. 8×'ten itibaren piksel ızgara çizgileri.
  4. Zoom alanında [crosshair](https://reactbits.dev/animations/crosshair) `x 0–31 · y 0–31` okur (Pixel Trail burada kapalı).
  5. Sonda [split-flap](https://reactbits.dev/text-animations/split-flap-text) `32×32 → 64×64` döner; 64×64 export (her kaynak pikseli 2×2 blok) 1:1 yanında görünür.
- **Aksiyonlar:** "Download 32×32 PNG" ve "Download 64×64 PNG", gerçek dosya (canvas.toBlob).
- **Mobil ve azaltılmış hareket:** pin yok, adımlar statik bir sıra.
- **Kabul:** her adım tam sayı ölçek; indirilen PNG'ler 32×32 ve 64×64, saydam.

### 5.8 07 / HD — "Need a splash? Ask for HD."

- **Alt cümle:** "A separate image type, 1024×1024 — not an upscale of the sprite."
- **Düzen:** ayrı zeminli panel. Küçük 96 px sprite solda. HD illüstrasyon geniş alanda.
- **Hareket:** pinsiz scrub; HD, hücre ızgaralı basamaklı maskeyle neredeyse tam genişliğe açılır ([scrubbed-bento-gallery](https://demos.gsap.com/demo/scrubbed-bento-gallery) kompozisyonu).
- **Performans:** HD yalnız bölüm yaklaşınca, WebP/AVIF, `decoding="async"`.

### 5.9 08 / Jobs — "Keep working while jobs run."

- **Alt cümle:** "Jobs run in the background. If one candidate fails, only that one runs again."
- **Düzen:** solda iş düğümü `1 job · 4 candidates`; sağa 4 SVG dal; dalların ucunda gerçek küçük resimler ([Fleet](https://fleet-template-omega.vercel.app/) yerleşimi, [Sub-agent Fanout](https://interfaces.show/sub-agent-fanout/) ağacı).
- **Hareket:**
  - Dallar stroke-dashoffset ile çizilir; çalışan dalda kısa nabız ([Agent Flow](https://kokonutui.pro/docs/components/heroes#agent-flow-hero) fikri, §8).
  - Her dalda 3×3 [lattice-loader](https://reactbits.dev/micro/lattice-loader) dalgası.
  - Dallar farklı anlarda biter (1,5–4 s).
  - Dal 3 "failed · retrying" der (glow yok), yalnız o yeniden çalışıp tamamlanır.
- **Aksiyonlar:** Replay, Show results.
- **Kabul:** metinde "parallel AI agents" yok (kanıt gelene dek).

### 5.10 09 / Export — "Every asset, ready as PNG."

- **Alt cümle:** "Browse what you made. Every file is a clean, transparent PNG."
- **Düzen:** sonlu, düz ızgara: önce 4 okçu, sonra 18 piksel asset; 2 HD ayrı satırda. Seçili asset için export paneli: dosya adı, ölçü, saydamlık (gerçek alfa) ve "Download sample PNG".
- **Hareket:**
  - Girişte okçular Flip ile ilk satıra yerleşir (tam piksel kayma; ölçek ve dönme yok).
  - İsteğe bağlı sürükleyerek gezinme ([draggable-grid](https://www.originkit.dev/components/draggable-grid?preset=base) ya da GSAP Draggable + Inertia, tam piksele snap).
- **Kabul:** dikey sayfa kaydırması, ok tuşları ve dokunarak seçme bozulmaz.

### 5.11 10 / Features — bölüm dizini

- **Düzen:** solda dokuz sekme (Pick, Edit, Pose, Recolour, Alpha, True size, HD, Jobs, Export). Sağda sabit önizleme kutusu ve tek satır açıklama ([vertical-tabs](https://uselayouts.com/docs/components/vertical-tabs), arka yığın kart yok).
- **Hareket:** yaklaşık 6 s'de bir otomatik ilerler, ince ilerleme çizgisi dolar. Üzerine gelince ya da odaklanınca durur, kullanıcı etkileşiminden sonra kapanır ([Quartz expandable-features](https://tailark.com/blocks/quartz/expandable-features), §8). Azaltılmış harekette otomatik ilerleme yok.
- **Aksiyon:** her sekmede "Go to section".

### 5.12 Download — "Make your game art."

- **Düzen:** ortalanmış büyük başlık, tek "Download for macOS" butonu, altında "Apple silicon · Windows coming soon".
- **Buton katmanları:**
  - [magnetic-button](https://demos.gsap.com/demo/magnetic-button-overwrite-modes): en çok birkaç px, tıklama alanı sabit.
  - [Pixel Ripple](https://vibrant.design/feed/l3nu9hy-pixel-ripple-button): hover'da buton içinde tek dalga.
  - [press-button](https://grootstudio.dev/components/press-button) çökmesi.
- **Arka plan:** bandın altında [8-bit piksel ateş](https://rbp-8-bit-template.vercel.app/) (§8), renkleri §2'deki paletten. Yalnız görünürken çalışır.

### 5.13 Footer (Sticky Footer)

- **Davranış:** sayfa yukarı kalkar, altındaki sabit footer açılır ([Sticky Footer](https://www.fancycomponents.dev/docs/components/blocks/sticky-footer); clip-path sarmalayıcı + fixed footer).
- **İçerik:**
  - Büyük kontur "GameArtCraft" wordmark ([stacked-outline-text](https://uselayouts.com/docs/components/stacked-outline-text) statik hâli).
  - İçinde imleç yaklaşınca dağılıp toplanan [dithered-logo](https://www.componentry.fun/docs/components/dithered-logo).
  - Linkler: Download, Features, `/downloads`.
  - "Pause motion".
  - © yılı.
- **Zemin:** isteğe bağlı, bir kez düşüp yerleşen piksel taşlar ([footer-02](https://www.originkit.dev/sections/footer-02) fikri, kendi kodumuzla).
- **Kabul:** küçük ekranda ve yakınlaştırmada linkler normal akışta erişilebilir.

## 6. Global katmanlar

| Katman | Tasarım |
| --- | --- |
| Nav | Sol marka, sağ "Download" ve "Pause motion". [directionally-aware-header](https://demos.gsap.com/demo/directionally-aware-header): aşağı kaydırınca saklanır, yukarıda döner. Klavye odağında ve menü açıkken saklanmaz. |
| Pixel Trail imleç | Tek Canvas 2D katman, pointer geçirgen. 8 px aralık, 7 px kare, açık ton, ~320 ms, 4 basamakta şeffafa söner. En çok 12 hücre, karede en çok 4 yeni örnek. Sanat, kontrol, link, metin ve oyun üstünde kapalı. Scroll ve sekme değişiminde temizlenir. Dokunmatik ve azaltılmış harekette yok ([pixel-trail](https://reactbits.dev/animations/pixel-trail)). |
| Yan adım göstergesi | ≥ 1100 px'te solda dokuz özellik adı, küçük. Görünürdeki bölüm seçili rengini alır; tıklayınca gider. Hero'dayken gizli, Download'dan önce çekilir ([lateral-pin-indicator](https://demos.gsap.com/demo/lateral-pin-indicator)). |
| Bölüm etiketleri | `NN / Name`, ScrambleText ile bir kez çözülür, sabit genişlik. |

## 7. Diğer sayfalar

| Sayfa | Tasarım |
| --- | --- |
| `/downloads` | macOS indirme (Apple silicon), sürüm notu linki, "Windows · coming soon". Arka planda [pixel-art-night](https://www.originkit.dev/components/pixel-art-night) tekniğiyle sahne ve seyrek piksel yağmuru (isteğe bağlı). Düzen ilhamı [OriginKit /app](https://www.originkit.dev/app) (yüzen pencere hariç). |
| 404 | [snake-404](https://www.originkit.dev/components/snake-404?preset=base), §2'deki görsel dile uyarlanır. Otomatik oynamaz, hemen görünen "Back home", klavye ve dokunma kontrolü. |

## 8. Ücretli bileşenler (Paid Recreate)

Bu bileşenler canlı incelendi; notlar ve ekran görüntüleri [paid-recreate.md](../landing-review/paid-recreate.md) içinde. Kodları alınmaz, davranışları GSAP ve Canvas 2D ile sıfırdan bileşen olarak yazılır.

| Sıra | Kaynak | Bizim bileşenimiz | Bölüm | Uyarlama |
| --- | --- | --- | --- | --- |
| 1 | [Image Generation Card](https://kokonutui.pro/preview/ai/image-generation-card) + [Dither Reveal Hero](https://kokonutui.pro/docs/components/heroes#dither-reveal-hero) | `CandidateReveal` | Hero, 01 / Pick | Kaba bloktan nete yaklaşık 1,5 s süren basamaklı çözülme. `Step n/30` sayacı etikette. Ardından 4 aday ve altlarında 32×32 hâlleri gelir. |
| 2 | [Fleet](https://fleet-template-omega.vercel.app/) + [Agent Flow](https://kokonutui.pro/docs/components/heroes#agent-flow-hero) darbesi | `JobFlow` | 08 / Jobs | İş 4 şeride açılır. Şeritler farklı anlarda biter. Biri hata verir ve yalnız o yeniden denenir. |
| 3 | [8-bit piksel alev CTA](https://rbp-8-bit-template.vercel.app/) + çentikli piksel buton | `DownloadBackdrop` | Download | Hücre tabanlı ateş canvas'ı bandın altında yanar, renkleri §2'deki paletten. Buton köşeleri piksel çentikli. |
| 4 | [Disintegrating Gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) | `AlphaParticles` | 05 / Alpha | Eşik yükselince silinen arka plan pikselleri kopup düşer, eşik geri çekilince geri gelir. WebGL yerine Canvas 2D. |
| 5 | [Collection Feature](https://kokonutui.pro/preview/feature/collection-feature) | `ToneSwatches` | 04 / Recolour | Renk noktasına tıklayınca 200 ms ease-out dolgu geçişi. Sürüklenebilir renk kutularının tıklama alternatifi. |
| 6 | [Quartz expandable-features](https://tailark.com/blocks/quartz/expandable-features) | `SectionIndex` | 10 / Features | vertical-tabs'a otomatik ilerleme: çizgi yaklaşık 6 s'de dolar, üzerine gelince durur, tıklanınca o bölüme gider. |
| 7 (isteğe bağlı) | [imageworks](https://rbp-imageworks-template.vercel.app/) | `GenerationHistoryGrid` | 09 / Export | Tek render, scroll ile 4×5 ızgaraya çoğalır. Yalnız "5 runs · 20 candidates" gerçek geçmişi varsa. |

## 9. Asset listesi

Önceki tur asset'leri kaldırıldı. Yeni görseller Codex imagegen ile üretilir; PixelLab kullanılmaz.

| Asset | Ölçü | Bölüm | Durum |
| --- | --- | --- | --- |
| Hero sahne görseli | 2560×1440 | Hero | §2'deki sanat yönü seçilince üretilir |
| 4 okçu (moss, pocket, ink, briar) | 96×96 RGBA | Hero, Pick, Edit, Pose, True size, Export | Yeniden eklenmeli |
| Okçuların uygulamada üretilen 32×32 ve 64×64 PNG'leri | 32/64 | Pick, True size, Export | Üretilmeli |
| Okçu `-aim` (nişan) | 96×96 | Pose | Yeniden eklenmeli |
| Okçu `-hd` | 1024×1024 (WebP/AVIF) | HD | Yeniden eklenmeli |
| Okçu `-edit` ("blue hood", alfa aynı) | 96×96 | Edit | Yeniden üretilmeli |
| Kırmızı ve mavi iksir + ton eşleme kaydı (3 çift + mantar pikselleri) | 48×48 | Recolour | Yeniden eklenmeli |
| Temizlenmemiş okçu (renkli zemin, 2 px hale) + temizlenmiş çıktı | 96×96 | Alpha | Yeniden üretilmeli |
| 20 alan asset'i (7 karakter, 9 eşya, 2 nesne, 2 HD) + manifest | 96/48/1024 | Export | Yeniden eklenmeli |
| GameArtCraft logosu | SVG | Loader, footer | DS'de var |
| OG görseli | 1200×630 | Paylaşım | Üretilmeli |

## 10. Teknik mimari

| Konu | Karar |
| --- | --- |
| Çatı | TanStack Start, `/` ve `/downloads` ön üretim (Tech Stack: Landing hareketi). |
| Dosya yapısı | `apps/web/src/features/product/`: `landing-content.ts` (metin ve asset yolları), `lib/gsap.ts` (eklenti kaydı), `lib/pixel-ops.ts` (loadImageData, paint, downscaleMajority, changedPixels, pixelateBlocks, ditherMix, thinPixels, paletteOf), `ui/landing.css` (§2 tokenları), `ui/views/` (loader, hero, nav, trail), `ui/views/sections/<bölüm>.tsx + .css`. §8'deki bileşenler ilgili bölümün yanında durur. |
| Durum | Tek paylaşılan değer: seçilen aday (`archer`), `LandingPage` içinde. Başka global durum yok. |
| Çizim | Canvas 2D. WebGL yok (hedef sıfır bağlam). three/ogl/motion yok. |
| Kod kaynağı | Ücretsiz kütüphane kodu alınabilir. Ücretli/kapalı bileşenler §8'deki gibi davranıştan yeniden yazılır. GSAP dışında yeni bağımlılık yok. |
| OriginKit | Ücretli CLI (günde 3 ücretsiz indirme; `--dry-run` da hak harcar). Doğrudan projeye kurmak global CSS'e font ve tema ekler; bu yüzden ayrı bir klasöre indirilip yalnız gereken kod alınır. Gerekenler: snake-404, draggable-grid (koşullu). |
| Lint | oxlint type-aware: karmaşıklık ≤ 20, bitwise yok, iç içe ternary yok, consistent-return, promise-function-async, a11y kuralları (rol yerine native input). |

## 11. Erişilebilirlik ve performans bütçesi

| Konu | Hedef |
| --- | --- |
| LCP | < 2,5 s. Hero metni ve Download loader'ı beklemez. |
| Bayt | İlk yük < 1 MB görsel. HD'ler tembel ve sıkıştırılmış. Oyun kodu (404) tembel. |
| WebGL | 0 bağlam. |
| Pin | 1 (yalnız masaüstü). |
| Döngüler | Boşta ve ekran dışında 0 rAF. |
| Klavye | Her etkileşim düğme, radio ya da range ile. Görünür odak halkası. |
| Hareket | `prefers-reduced-motion` ve "Pause motion" ile sayfa tamamen statik ve eksiksiz. |
| JS'siz | Başlıklar, metinler, asset'ler ve Download okunur. |

## 12. Yapım sırası ve kabul ölçütleri

1. Asset'lerin geri gelmesi, `lib/gsap.ts`, `lib/pixel-ops.ts`.
2. Tasarım yönü: iki yön Hero (prompt → 4 aday) ve 01 / Pick üzerinde. Kullanıcı birini onaylar; tokenlar ve fontlar §2'ye yazılır.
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
| Sanat yönü (Hero görseli, tipografi, palet) | §2'deki iki yön | İlk prototipte kullanıcı seçer |
| Okçuların kırmızı rengi | Mevcut kalsın / yeni sanat yönüne uygun tonda yeniden üretilsin | Sanat yönü seçilince sorulacak |
| "1 prompt → 20 varyant" | Yok / galeride "5 runs · 20 candidates" geçmişi | İsteğe bağlı; 16 ek okçu gerekir |
| Paralel iş iddiası | "Jobs run in the background" / "parallel" | Kanıt gelene dek ilki |
| Gerçek indirme linki | Yer tutucu / gerçek sürüm | Sürüm hazır olunca |
