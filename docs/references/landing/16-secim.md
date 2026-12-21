# 16 · Kesin seçim: hangilerini kullanıyoruz (v4)

Bu dosya senin beğendiklerinden birbiriyle uyumlu olanları seçiyor. v3 üç bağımsız incelemeden sonra yazıldı:

- [Astra · ilk inceleme](../landing-review/astra-16-review.md)
- [Astra 6.3 medium · son inceleme](../landing-review/astra-16-final.md)
- [Opus medium · son inceleme](../landing-review/opus-16-final.md)

Son turun en önemli bulgusu şu: önceki seçim, MVP 1'in gerçek akışıyla ([PRD](../../prd/mvp-01-single-image-production.md)) birkaç yerde çelişiyordu. v3'te her bölüm, PRD'de yazan gerçek bir davranışı gösteriyor. Kim neyi önerdi ve neyi kabul ettiğim en alttaki tabloda.

**Kod kaynağı kısaltmaları:**

- **Al:** ücretsiz kod alınıp uyarlanır.
- **CLI:** OriginKit bileşeni (`bunx --bun originkit@latest add <ad>`).
- **Yaz:** kapalı ya da ücretli kod; fikir alınıp yeniden yazılır.
- **GSAP:** resmî demodan uyarlanır.
- **Var:** sayfada zaten bulunan kod.

## Senin seçimlerin: kalan ve çıkan (özet)

Bu özet senin bölüm numaralarına göre düzenlendi. ✅ kullanılıyor, 🔶 yalnız fikir ya da kısmen, ⏸ sonraya, ❌ çıktı.

| Senin bölümün | ✅ Kalan | 🔶 / ⏸ | ❌ Çıkan |
| --- | --- | --- | --- |
| 01 Hero | pixel-trail (global imleç), shader-on-scroll (hero çıkışı), dithered-logo (footer logosu), dither-upload (poz bölümü) | 🔶 Cofounder, Agenta · ⏸ pixel-art-night, Drizzle Pixel Rain (`/downloads` için) | grid-motion |
| 02 Başlık | ScrambleText, split-flap-text, SplitText satır maskesi (yeni) | 🔶 stacked-outline-text (footer'da statik) | shuffle, particle-text, true-focus, liquid-index, shatter-type, gravity-letters, morphing-glyph-cloud |
| 03 Prompt / aday | Diffusion Denoiser + generative-grid, Contact Sheet | 🔶 refine-frame (yalnız mantar), Eval Runner (fikir), ai-saas (fikir) · ⏸ imageworks "1 → 20" (isteğe bağlı) | prompt-bar, card-swap, orbit-card-stack, flip-carousel, target-cursor |
| 04 Düzenleme | rewrite-diff | — | ripple-displacement-slider, halftone-reveal, user-cursor |
| 05 Alfa | Eşik sürgüsü (yeni) + az Physics2D | — | pixelreveal |
| 06 Boyut / HD | crosshair, split-flap, tam sayı zoom (yeni), scrubbed-bento (HD) | — | image-mask-on-scroll, focus-lens |
| 07 Agent | Sub-agent Fanout, Fleet yerleşimi, lattice-loader | 🔶 Agent Flow Hero (tek DrawSVG çizgi) | Orb, animated-border-trail |
| 08 Asset | draggable-grid (koşullu), Physics2D (alfa) | ⏸ dynamic-grid-gallery, gravity-wall, folder-interaction | sticker-peel |
| 09 Özellik / scroll | vertical-tabs (bölüm dizini), lateral-pin-indicator (özellik adım göstergesi) | — | stacked-sections, skiper 19, skiper 32, hover-image-reveal, softfocus, humantouch |
| 10 CTA / footer | magnetic-button, press-button, Pixel Ripple Button, Sticky Footer, snake-404 | 🔶 OriginKit /app · ⏸ fold-send, Tear Ticket, pixel-tetris, pixel-run, flap | lightfall, animated-footer, footer-bounce, footer-02 (taşları kendimiz yazarız) |
| 11 Küçük etkileşimler | pixel-trail, directionally-aware-header, hareket durdurma düğmesi | — | pixel-canvas, okçu gözleri, Pong, click-spark |

Her çıkanın nedeni en alttaki "Beğendiğin ama bu sürümde kullanılmayanlar" tablosunda.

## Sayfa genelinde kurallar

| Kural | Ne demek |
| --- | --- |
| Açılış yeniden tasarlanır (v4) | Kullanıcı kararı (2026-12-18): loader ve hero, beğenilen hero bileşenleri ve Awwwards loader referanslarıyla baştan yapılır. Hero "prompt → 4 aday" anını gösterir, seçim 2. bölümde 32×32 karşılaştırmasıyla yapılır. |
| Hikâye yok, özellik var | Sayfa bir karakterin yolculuğunu anlatmaz; her bölüm bir MVP özelliğini kendi sabit örneğiyle doğrudan gösterir. Başlık özelliğin adı, altında tek cümle ne işe yaradığı, yanında canlı kanıt. Örnek sprite'lar (okçu, iksir) yalnız gösterim malzemesi. |
| Her iddia gerçek bir dosyaya ve PRD'ye dayanır | Gösterilen önce/sonra, 32×32, 64×64, HD ve PNG gerçek dosyalar. MVP'de olmayan davranış gösterilmez. Demo "Interactive example" olarak etiketlenir. |
| Palet sayfa kabuğu için | Gece-göl paleti, turuncunun yalnız butonda olması ve "rastgele küre yok" kuralı arka plana, efektlere ve arayüze uygulanır. **Ürün sanatı (sprite, iksir, HD) kendi renklerini korur.** Galerideki asset'ler yine de genel uyum için gözden geçirilir. |
| Nane = seçili | Nane vurgu rengi yalnız seçim, aktif durum ve odak için kullanılır. Süs olarak kullanılmaz. |
| Masaüstünde tek pin, en fazla bir WebGL bağlamı | Pin yalnız "gerçek boyut" bölümünde. Hero çıkışı mümkünse Canvas 2D ile yapılır (hedef: sıfır WebGL). Pin olmayan bölümlerde scroll'a bağlı hareket serbest, ama hepsi tek seferlik olmak zorunda değil. Mobilde, kısa ekranda ve azaltılmış harekette pin yok. |
| Bayt bütçesi | HD görseller her biri yaklaşık 1,8 MB. HD, bölüme yaklaşınca, AVIF veya WebP olarak yüklenir. Oyun ve HD kodu tembel yüklenir. |
| Yasaklar | Eğik kart yok. İmleç yanında yüzen önizleme yok (mevcut lens dahil). Tek kenar şeridi, keycap, uygulama penceresi kopyası, modal yok. Yazı yalnız Mitr ve Atkinson Hyperlegible Mono; canvas üstündeki yazılar dahil. |
| Durdurulabilir | Nav'da hareketi durdur düğmesi olur. Durunca bütün kanıtlar bitmiş halleriyle görünür, kontroller çalışır. |

## Global imleç: Pixel Trail (v3)

| Ayar | v3 | Neden |
| --- | --- | --- |
| Şekil | Kare, 8 CSS px aralık, 7 px boyalı kare, 1 px boşluk | Sprite'ın piksel ölçeğiyle aynı. 1440 px'te yaklaşık 180 sütun. Satırlar ayrı hesaplanır. |
| Renk | Açık `#CDD6D1`, 4 basamakta şeffafa söner | Nane "seçili" anlamına ayrıldı. Mavi sönme kömür zeminde leke bırakıyordu. |
| Ömür | ~320 ms, en fazla 12 hücre, karede en fazla 4 yeni örnek | Kısa, sınırlı iz. |
| Kapalı | Gooey, sparkle, glow, shine, click burst, reveal image | Neon değil. Burst butondaki dalgayla yarışırdı. |
| Nerede yok | Sanat ve sprite üstü, butonlar, linkler, metin, sürükleme ve karşılaştırma alanları, oyun; dokunmatik, klavye kullanımı, azaltılmış hareket, durdurulmuş sayfa | Ürünü kapatmasın. |
| Temizlenir | Scroll'da, sekme gizlenince, imleç sıçrayınca; sonra uyur | Döngü boşta çalışmaz. |

Yerel imleç her zaman görünür kalır. Upstream reactbits ayar birimleri kod alınmadan önce doğrulanır.

## Bölüm bölüm seçim (v3)

| # | Bölüm | Kullanılacaklar | Nasıl çalışır (PRD dayanağı) | Kaynak |
| --- | --- | --- | --- | --- |
| 0a | Loader (≤2 s, tavan 2,5 s) | [Paradox](https://paradox-game.io) siyah vuruş, [ZUI_OS](https://zui.ooo/) boot log, [Verdiqt](https://verdiqt.app/en) noktalardan toplanma + 000→100 sayaç, [Yogi Suria](https://ysuriadesign.co) dürüst sayaç, [Dumpling](https://dumplingdelivery.mailchimp.com/) her an görünen Skip, [dithered-logo](https://www.componentry.fun/docs/components/dithered-logo) | 250 ms tam siyah. Sol üstte mono boot log satırları gerçek yüklemeye bağlı akar (`> loading night-lake layers … ok`). Ortada GameArtCraft logosu dağınık noktalardan toplanır; köşede dev mono sayaç 000→100, gerçek yükleme bitmeden 080'de bekler. Son karede logo noktaları dağılıp hero sahnesinin dither hücrelerine dönüşür ve sahne mozaikten nete çözülür (loader'ın son karesi hero'nun ilk karesi). Skip ilk kareden görünür; oturumda bir kez; azaltılmış harekette anında biter. | Yaz + GSAP |
| 0b | Hero | [pixel-art-night](https://www.originkit.dev/components/pixel-art-night) paralaks tekniği, [Cofounder](https://vibrant.design/website/80g9vjk-cofounder-s-hero-section) oranı, [Agenta](https://template-agenta.vercel.app/) / [dither-upload](https://www.uicapsule.com/ui/dither-upload) dither çözülmesi, [Drizzle](https://vibrant.design/feed/jbx8hwb-drizzle-pixel-rain-landing) seyrek piksel yağmuru, [pixel-trail](https://reactbits.dev/animations/pixel-trail) | Tam ekran, mevcut onaylı gece-göl sahnesi (`scene.png`; yeni görsel üretilmez) imleç ve scroll ile hafif paralaksla kayar; üstünde Canvas 2D ateş böceği/piksel yağmuru katmanı. Sol altta büyük sahnede küçük duran Cofounder oranında başlık "Game art from a prompt.", mono alt satır ve turuncu Download. Kıyıda prompt satırı yazılır, 4 okçu dither'dan çözülerek kıyıya iner ("4 candidates"). Seyrek nane piksel yağmuru ya da ateş böceği katmanı. | Yaz + GSAP |
| 1 | Hero çıkışı + başlık dili | [shader-on-scroll](https://demos.gsap.com/demo/shader-on-scroll) fikri, Canvas 2D ile; [ScrambleText](https://demos.gsap.com/plugin/scrambletext) mono etiketler; SplitText satır maskesi | Hero zemini kısa ve basamaklı bir dither ile koyu zemine erir. Her bölüm başlığı, SplitText satır maskesiyle aşağıdan bir kez açılır. `01 / PICK` gibi mono etiketler ScrambleText ile çözülür. | GSAP |
| 2 | 32×32'de seç | [Contact Sheet](https://kokonutui.com/docs/media/contact-sheet) işaretleri, [Diffusion Denoiser](https://interfaces.show/diffusion-denoiser/) + [generative-grid](https://paceui.com/components/crafts/generative-grid) basamaklı çözülme | Hero'daki 4 adayın altında, uygulamanın ürettiği 32×32 hâlleri 1:1 görünür (PRD: "her aday özgün görselin yanında 32×32 hâliyle"). Kaba bloktan nete tek bir basamaklı çözülmeyle gelirler. 32×32'de okunmayan aday Contact Sheet çizgisiyle elenir, seçilen daire alır. Seçim tıklama, dokunma ya da klavyeyle yapılır. | Al + Yaz |
| 3 | Kelimelerle düzenle | [rewrite-diff](https://reactbits.dev/micro/rewrite-diff) | Okçu için görünür bir talimat verilir, örneğin "Give the archer a blue hood". Değişen kelime bir kez yanar. Değişen pikseller tam okçuda ve büyütülmüş kesitte aynı anda belirir. **Yeni asset:** her okçu için görünür bir düzenleme çifti (mevcut "fire" düzenlemesi yalnız 23–27 piksel değiştiriyor, fazla zayıf). | Al |
| 4 | Referanstan yeni poz | [dither-upload](https://www.uicapsule.com/ui/dither-upload) | Referans okçu solda görünür kalır. Sağda "Draw the bow." ile `-aim` hâli kısa bir dither çözülmesiyle gelir. Ayrı bir Asset olarak etiketlenir. | Yaz + Var |
| 5 | Renk eşleme, mantar korunur ★ | Sürüklenebilir renk kutuları (Draggable), [refine-frame](https://reactbits.dev/micro/refine-frame) yalnız mantar kesiti için | PRD'deki gerçek akış: kırmızı iksirin üç tonu üç maviye eşlenir; aynı tonu taşıyan mantar pikselleri de seçilir; kullanıcı eşlemeyi ayarlar ve mantar serbest kalır. Ziyaretçi kırmızı kutuyu maviye sürükler, iksir anında değişir, mantar önce yanar sonra bırakılır. AI işi yok: "No AI job. Runs offline." Klavye ve önce/sonra düğmeleri de var. | Yaz + Var |
| 6 | Alfa temizliği | Eşik sürgüsü; isteğe bağlı az sayıda Physics2D piksel ([create-physics-based-effects](https://demos.gsap.com/demo/create-physics-based-effects)) | PRD akışı: eşik yükselince ince yay ipi kaybolur, geri çekince temizlik eşik öncesi kaynaktan yeniden uygulanır ve ip geri gelir. Damalı ve koyu zeminde gösterilir. Yalnız silinen pikseller hareket eder. **Yeni asset:** gerçek temizlik öncesi kaynak ve uygulamanın çıktısı. | Yaz + GSAP |
| 7 | Gerçek boyut, tek pin ★ | Tam sayı adımlı yakınlaştırma 1:1 → 16×, [crosshair](https://reactbits.dev/animations/crosshair) (yalnız bu alanda), [split-flap-text](https://reactbits.dev/text-animations/split-flap-text) | Okçunun gerçek 32×32 PNG'si 32 CSS px'te başlar. Scroll'la 1×, 2×, 4×, 8×, 16× adımlarıyla büyür; ara ölçek yok. Crosshair 0–31 koordinat okur. Sonda split-flap `32×32 → 64×64` döner ve 64×64 export'un her pikseli 2×2 blok olarak gösterilir (PRD hedef ölçü). Lens kodundan yalnız örnekleme mantığı alınır; imleç yanı büyüteç ve magenta işaretler kullanılmaz. | GSAP + Yaz |
| 8 | HD görsel | [scrubbed-bento-gallery](https://demos.gsap.com/demo/scrubbed-bento-gallery) kompozisyonu, pinsiz | Ayrı bir panel: "HD art", sprite'ın büyütülmüşü değil, ayrı bir görsel türü. Kömür zeminde basamaklı maskeyle tam genişliğe açılır, scroll'a bağlı ama pinsiz. HD yalnız bölüme yaklaşınca yüklenir. | GSAP |
| 9 | Arka plan işleri | [Sub-agent Fanout](https://interfaces.show/sub-agent-fanout/), [Fleet](https://fleet-template-omega.vercel.app/) yerleşimi, DrawSVG dallar, [lattice-loader](https://reactbits.dev/micro/lattice-loader) | Bir işin 4 aday sırası dallara ayrılır. Biri hata verir, yalnız o sıra yeniden denenir, diğer üçü korunur (PRD yeniden deneme). Dallar gerçek dosya küçük resimlerinde biter. Potion buraya girmez, çünkü yerel bir işlem. "Parallel AI agents" ifadesi yalnız uygulamada gerçek bir eşzamanlılık kaydı alınırsa yazılır; o zamana kadar "Jobs run in the background" kullanılır. Replay ve "Show results" düğmeleri var. | Al + Yaz + GSAP |
| 10 | Asset alanı + PNG export | [draggable-grid](https://www.originkit.dev/components/draggable-grid?preset=base) ya da kendi sonlu ızgaramız + GSAP Draggable; "Grid items view" Flip yeniden dizilişi (dosya 15) | İş dallarından gelen dosyalar, Flip ile galerinin ilk satırına yerleşir: tam piksel kayma, ölçekleme ve dönme yok. Altında sonlu ve düz bir ızgarada 18 piksel asset, ayrıca 2 HD. Seçili dosyada "Export PNG" görünür: ad, boyut (32 / 64), şeffaflık ve gerçek "Download sample PNG". | CLI veya Yaz + GSAP |
| 11 | Bölüm dizini | [vertical-tabs](https://uselayouts.com/docs/components/vertical-tabs) (arka yığın kartsız) | Ayrı bir özet değil, kanıtlara geri dönmeyi sağlayan bölüm dizini: Pick, Edit, Pose, Recolour, Alpha, True size, HD, Jobs, Export. Sekme seçilince sabit kutuda o bölümün sonucu görünür, tıklayınca bölüme gider. | Al |
| 12 | Download CTA | Turuncu "Download for macOS": [press-button](https://grootstudio.dev/components/press-button) + [Pixel Ripple Button](https://vibrant.design/feed/l3nu9hy-pixel-ripple-button) + hafif [magnetic-button](https://demos.gsap.com/demo/magnetic-button-overwrite-modes) | Butonun içinde tek piksel dalgası, basınca çökme, birkaç px mıknatıs; tıklama alanı sabit. Yanında "Apple silicon" yazar. Windows sessiz bir "coming soon" metni. | Al + Yaz + GSAP |
| 13 | Footer | [Sticky Footer](https://www.fancycomponents.dev/docs/components/blocks/sticky-footer), statik kontur wordmark + [dithered-logo](https://www.componentry.fun/docs/components/dithered-logo) | Sayfa kalkar, footer açılır. Logo, imleç yaklaşınca dağılıp toplanır. Zeminde bir kez yerleşen piksel taşlar isteğe bağlı: kömür, gece mavisi, yeşilsiz, kendi şekillerimiz. Linkler küçük ekranda normal akışta. | Al |
| 14 | 404 | [snake-404](https://www.originkit.dev/components/snake-404?preset=base) | Otomatik oynamaz, hemen görünen "Back home" linki var. Klavye ve dokunma kontrolü sunar. Paletimize çevrilir. | CLI |

## Üç imza anı

| Anı | Nerede | Ne olur |
| --- | --- | --- |
| **Özellik adım göstergesi** | Tüm sayfa | [lateral-pin-indicator](https://demos.gsap.com/demo/lateral-pin-indicator): yanda `Pick · Edit · Pose · Recolour · Alpha · True size · HD · Jobs · Export` listesi; aktif özellik nane olur, tıklayınca o bölüme gider. Ziyaretçi neyin anlatıldığını ve neyin kaldığını her an görür. |
| **Renk kutusunu sürükle, mantarı kurtar** | Bölüm 5 | Kırmızı kutu maviye sürüklenir, iksir anında değişir. Aynı tondaki mantar pikselleri yanar, eşleme ayarlanınca mantar eski rengine döner. PRD'nin birebir anlattığı davranış, AI'sız ve çevrimdışı. |
| **1:1'den 16×'e tam sayı adımlarla** | Bölüm 7 (tek pin) | 32 piksel genişliğindeki gerçek sprite, basamak basamak ekranı dolduran bir piksel ızgarasına dönüşür. Crosshair koordinat okur, split-flap `32×32 → 64×64` döner. Sayfadaki en büyük ölçek değişimi. |

## Gereken yeni asset'ler

| Asset | Neden |
| --- | --- |
| Her okçu için uygulamanın ürettiği 32×32 ve 64×64 PNG | 2, 7 ve 10. bölümlerin kanıtı; indirilen dosya da aynı olur. |
| Her okçu için görünür bir kelime düzenlemesi (önce/sonra) | Bölüm 3. |
| Gerçek alfa kaynağı ve uygulamanın temizlediği çıktı | Bölüm 6, eşiğin geri alınabilirliği. |
| İksirin kırmızı → mavi ton eşleme kaydı (3 çift + mantar pikselleri) | Bölüm 5. |
| HD'lerin AVIF veya WebP sürümleri | Bayt bütçesi. |
| OG görseli | Paylaşım önizlemesi. |
| (İsteğe bağlı) 16 ek okçu adayı | Yalnız "Generate again" geçmişi olarak, "5 runs · 20 candidates" etiketiyle, galeride. |

Galerideki 20 asset'in uyumu ayrıca gözden geçirilir.

## Ücretli bileşenler: kodunu almadan sıfırdan yazılacaklar

Bu bileşenler canlı incelendi; notlar ve ekran görüntüleri [paid-recreate.md](../landing-review/paid-recreate.md) içinde. Kodları alınmıyor, davranışları GSAP ve Canvas 2D ile sıfırdan yazılıyor.

| Sıra | Bileşen | Bölüm | Bizim uyarlamamız |
| --- | --- | --- | --- |
| 1 | [Image Generation Card](https://kokonutui.pro/preview/ai/image-generation-card) + [Dither Reveal Hero](https://kokonutui.pro/docs/components/heroes#dither-reveal-hero) | 2 · 32×32'de seç | Kaba bloktan nete yaklaşık 1,5 s süren basamaklı çözülme. `Step n/30` sayacı mono etikette. Ardından 4 aday ve altlarında 32×32 hâlleri gelir. |
| 2 | [Fleet](https://fleet-template-omega.vercel.app/) (+ [Agent Flow](https://kokonutui.pro/docs/components/heroes#agent-flow-hero) darbesi) | 9 · Arka plan işleri | Cümle 4 şeride açılır. Şeritler farklı anlarda biter (yaklaşık 4–6 s). Biri hata verir ve yalnız o yeniden denenir. Renk kodlu alt çizgiler nane ve gece tonlarında. |
| 3 | [8-bit piksel alev CTA](https://rbp-8-bit-template.vercel.app/) + çentikli piksel buton | 12 · Download | Hücre tabanlı ateş canvas'ı, **soğuk renklerde** (gece mavisinden naneye) bandın altında yanar. Turuncu yalnız butonun kendisinde kalır. Buton köşeleri piksel çentikli. |
| 4 | [Disintegrating Gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) | 6 · Alfa | Eşik yükselince silinen arka plan pikselleri kopup düşer, eşik geri çekilince geri gelir. WebGL yerine Canvas 2D. |
| 5 | [Collection Feature](https://kokonutui.pro/preview/feature/collection-feature) | 5 · Renk eşleme | Renk noktasına tıklayınca 200 ms ease-out dolgu geçişi. Sürüklenebilir renk kutularının tıklama alternatifi olur. |
| 6 | [Quartz expandable-features](https://tailark.com/blocks/quartz/expandable-features) | 11 · Bölüm dizini | vertical-tabs'a otomatik ilerleme eklenir: ilerleme çizgisi yaklaşık 6 s'de dolar, üzerine gelince durur, tıklanınca o bölüme gider. |
| 7 (isteğe bağlı) | [imageworks](https://rbp-imageworks-template.vercel.app/) | "Generate again" geçmişi | Tek render, scroll ile 4×5 ızgaraya çoğalır. |

Elenenler:

- **Stipple Type:** noktalarla yazı değil; karıştırınca noktaya dönen mermer mürekkep efekti. Uyum puanı 2.
- **Kinetic Type:** uyum puanı 2.
- **Softfocus:** gerçek mozaik değil; bulanıklık ve nokta deseni.
- **NyxUI footer:** statik kesik kontur. Bizdeki kontur wordmark zaten bunu karşılıyor.
- **Skiper 76:** yalnız tıklamayla çalışıyor. Quartz ondan daha iyi.

## Senden istediğim OriginKit bileşenleri (v3)

| Sıra | Ad | Not |
| --- | --- | --- |
| 1 | `snake-404` | 404 sayfası. Kesin. |
| 2 | `draggable-grid` | Koşullu: ek bağımlılık getirmiyor ve sonsuz sarma kapatılabiliyorsa. Yoksa kendi ızgaramızı GSAP Draggable ile yazarız. |

Listeden çıkanlar:

- **pixelreveal:** yerine PRD'deki eşik sürgüsü geldi.
- **morphing-glyph-cloud:** ScrambleText ve rewrite-diff'in yanında üçüncü yazı efekti olurdu.
- **footer-02:** taşları kendimiz yazarız.

## Beğendiğin ama bu sürümde kullanılmayanlar

**Durumlar:**

- **Referans:** fikir olarak yaşıyor.
- **Sonraya:** başka bir sayfada ya da ileride.
- **Çıktı:** bir kurala ya da PRD'ye takılıyor.
- **Geri döndü:** v3'te tekrar kullanılıyor.

| Bileşen | Senin bölümün | Durum | Neden | Geri dönebileceği yer |
| --- | --- | --- | --- | --- |
| [split-flap-text](https://reactbits.dev/text-animations/split-flap-text) | 02 Başlık | **Geri döndü** | 64×64 artık PRD'de gerçek bir export ölçüsü. | Bölüm 7. |
| [scrubbed-bento-gallery](https://demos.gsap.com/demo/scrubbed-bento-gallery) | 08 Asset | **Geri döndü** | HD paneli için. | Bölüm 8. |
| [Contact Sheet](https://kokonutui.com/docs/media/contact-sheet) | 03 Prompt | **Geri döndü** | 32×32'de seçme işaretleri. | Bölüm 2. |
| [imageworks](https://rbp-imageworks-template.vercel.app/) "1 → 20" | 03 Prompt | Sonraya | MVP'de bir iş en fazla 4 aday üretir. 20, ancak "Generate again" geçmişi olarak dürüst gösterilir. | Galeride "5 runs · 20 candidates" (isteğe bağlı). |
| [morphing-glyph-cloud](https://www.originkit.dev/components/morphing-glyph-cloud) | 02 Başlık | Çıktı | Üçüncü yazı efekti olurdu, ücretli. | — |
| [pixelreveal](https://www.originkit.dev/components/pixelreveal) | 05 Alfa | Çıktı | PRD'deki eşik sürgüsü daha doğru bir kanıt. | — |
| [target-cursor](https://reactbits.dev/animations/target-cursor) | 03 Prompt | Çıktı | Contact Sheet işaretleri aynı işi görüyor. | — |
| [image-mask-on-scroll](https://demos.gsap.com/demo/image-mask-on-scroll) | 15 GSAP | Çıktı | Pin, daha güçlü kanıt olan tam sayı yakınlaştırmaya verildi. | — |
| [Eval Runner](https://interfaces.show/eval-runner/) | 03 Prompt | Referans | Kanıt fikri 32×32 seçimde yaşıyor. | — |
| [prompt-bar](https://reactbits.dev/micro/prompt-bar) | 03 Prompt | Çıktı | Hero'da prompt satırı zaten var. | — |
| [refine-frame](https://reactbits.dev/micro/refine-frame) | 03 Prompt | Kısmen | Yalnız mantar kesitinde. | Bölüm 5. |
| [grid-motion](https://reactbits.dev/backgrounds/grid-motion) | 01 Hero | Çıktı | Eğik duvar. | — |
| [pixel-art-night](https://www.originkit.dev/components/pixel-art-night), [Drizzle Pixel Rain](https://vibrant.design/feed/jbx8hwb-drizzle-pixel-rain-landing) | 01 Hero | Sonraya | Onaylı hero'yu değiştirirdi. | `/downloads` arka planı. |
| [Cofounder hero](https://vibrant.design/website/80g9vjk-cofounder-s-hero-section), [Agenta](https://template-agenta.vercel.app/), [ai-saas](https://rbp-ai-saas-template.vercel.app/), [OriginKit /app](https://www.originkit.dev/app) | 01, 03, 10 | Referans | Düzen ve oran ilhamı. | `/downloads`. |
| [shuffle](https://reactbits.dev/text-animations/shuffle), [particle-text](https://reactbits.dev/text-animations/particle-text), [true-focus](https://reactbits.dev/text-animations/true-focus), [liquid-index](https://uselayouts.com/docs/components/liquid-index), [shatter-type](https://pro.reactbits.dev/docs/components/shatter-type), [gravity-letters](https://pro.reactbits.dev/docs/components/gravity-letters) | 02 Başlık | Çıktı | Yazı dili ScrambleText + SplitText ile sınırlı. | — |
| [stacked-outline-text](https://uselayouts.com/docs/components/stacked-outline-text) | 02 Başlık | Kısmen | Footer'da statik kontur kaldı. | 404'te fırlatılabilir oyuncak. |
| [card-swap](https://reactbits.dev/components/card-swap), [orbit-card-stack](https://www.componentry.fun/docs/components/orbit-card-stack), [flip-carousel](https://demos.gsap.com/demo/flip-carousel) | 03 Prompt | Çıktı | 4 aday yan yana görünmeli. | — |
| [ripple-displacement-slider](https://www.vengenceui.com/components/ripple-displacement-slider), [halftone-reveal](https://reactbits.dev/animations/halftone-reveal) | 04 Düzenleme | Çıktı | Bükme ve halftone sprite'ı bozuyor. | — |
| [user-cursor](https://pro.reactbits.dev/docs/components/user-cursor), [Orb](https://ui.elevenlabs.io/docs/components/orb), [animated-border-trail](https://animata.design/docs/motion/animated-border-trail) | 04, 07 | Çıktı | İş dalları okunmaz olur; Orb three.js. | — |
| [Agent Flow Hero](https://kokonutui.com/docs/pro) | 07 Agent | Referans | Dal başına tek DrawSVG çizgisi olarak. | Bölüm 9. |
| [dynamic-grid-gallery](https://uselayouts.com/docs/components/dynamic-grid-gallery), [gravity-wall](https://www.uicapsule.com/ui/gravity-wall) | 08 Asset | Sonraya | Tek galeri yeter. | Asset sayısı yüzlere çıkınca. |
| [sticker-peel](https://reactbits.dev/animations/sticker-peel), [folder-interaction](https://uselayouts.com/docs/components/folder-interaction) | 08 Asset | Çıktı / Sonraya | Peel pikselleri büküyor; MVP'de paket export yok. | Paket export gelirse folder. |
| [stacked-sections](https://animata.design/docs/scroll/stacked-sections), [skiper 19](https://skiper-ui.com/v1/skiper19), [skiper 32](https://skiper-ui.com/v1/skiper32), [softfocus](https://rbp-softfocus-template.vercel.app/), [hover-image-reveal](https://www.originkit.dev/components/hover-image-reveal), [humantouch](https://rbp-humantouch-template.vercel.app/) | 09 Scroll | Çıktı | Tek pin kuralı, kenar şeridi, imleç yanı önizleme yasağı ya da tekrar. | — |
| [fold-send](https://reactbits.dev/micro/fold-send), [Tear Ticket](https://reactbits.dev/micro/tear-ticket) | 10 CTA | Sonraya | Gönderme anı yok. | Windows bekleme listesi formu gelirse. |
| [lightfall](https://reactbits.dev/backgrounds/lightfall), [animated-footer](https://www.vengenceui.com/components/animated-footer), [footer-bounce](https://demos.gsap.com/demo/footer-bounce), [footer-02](https://www.originkit.dev/sections/footer-02) | 10 Footer | Çıktı / Kısmen | İkinci arka plan ya da Sticky Footer ile çakışma; taşlar kendi kodumuzla. | — |
| [pixel-tetris](https://www.originkit.dev/components/pixel-tetris), [pixel-run-game](https://www.originkit.dev/components/pixel-run-game), flap | 10 Oyunlar | Sonraya | İndirme doğrudan bağlantı. | Uzun güncelleme ekranı olursa. |

## Üç inceleme: kim ne dedi, karar ne

| Konu | Astra (son) | Opus (son) | Karar |
| --- | --- | --- | --- |
| İkinci seçim ekranı | Hero'yla çakışıyor, tek seçim paylaşılmalı | Hero zaten seçiyor; 32×32'de seç bölümüne çevir | **Opus**, Astra'nın seçim kurallarıyla birlikte. |
| 1 → 20 varyant | MVP 4 aday; yalnız dürüst etiketle | Kaldır | **İsteğe bağlı** galeri geçmişi. Senin istediğin yapı dürüst hâliyle duruyor. |
| Kelime düzenlemesi | Turuncu ateş yerine nane bir düzenleme | — | **Görünür bir düzenleme çifti üretilecek.** Renk serbest, çünkü ürün sanatı paletten muaf. |
| Recolour | 3 gerçek ton eşlemesini göster | Sürüklenebilir kutu; mantar serbest bırakılır, AI işi yok | **Opus**, PRD bunu birebir anlatıyor. İmza anı. |
| Alfa | Geri alınabilir gerçek örnek | Gerçek kaynakta eşik sürgüsü | **İkisi aynı**, PRD'ye uygun. pixelreveal çıktı. |
| Pin | Bento maskeli HD açılışı | Tam sayı adımlı zoom + 64×64; HD ayrı ve pinsiz | **Opus pin için, Astra'nın bento fikri HD paneli için.** |
| Paralel işler | Eşzamanlılık kanıtsız | İksir yerel; başarısız sıra yeniden denensin | **İkisi.** "Parallel" yalnız kanıtla yazılır. |
| Süreklilik | MotionPath ile nane işaret | Okçu ilerleme işareti olur (Flip) | **İkisi de çıktı** (senin kararın): hikâye yok, yalnız özellik adım göstergesi. |
| Başlıklar | Glif bulutunu düşür | SplitText satır maskesi ekle, glif bulutunu kaldır | **Kabul.** |
| 9'lu özet | Kaldır, dizini kullan | vertical-tabs kalsın | **Birleşik**: vertical-tabs bölüm dizini olur. |
| Pixel Trail | 8 px aralık, 320 ms, 12 hücre | Nane değil açık renk; sanat üstünde kapalı; scroll'da temizle | **İkisi birden.** |
| Palet | Sergilenen sanat da denetlensin | Palet kuralı sanatı reddediyor; kabukla sınırla | **Opus**, galeri yine gözden geçirilir. |
| Bayt | — | HD'ler 1,8 MB; yalnız seçileni, AVIF/WebP | **Kabul.** |
| OriginKit | snake-404 ve pixelreveal öncelikli | Yalnız snake-404; draggable-grid koşullu | **Opus**: pixelreveal'in yerini eşik sürgüsü aldı. |
