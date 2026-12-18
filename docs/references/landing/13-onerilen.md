# Önerilen bileşenler ve sayfa planı

Bu sayfa önerimdir. GSAP demo seçimleri [15-gsap-demolari.md](15-gsap-demolari.md) dosyasından alındı. Diğer bölümler seçenekleri listeler. Her landing bölümü için bir ana bileşen ve bir yedek seçtim.

Kurallar:
- Uygulama arayüzü göstermiyoruz.
- Yalnızca Mitr ve Atkinson Mono fontlarını kullanıyoruz, piksel font yok.
- Renk paleti gece gölü: #0B1E28, #0C2C3E, #163D57 ve #CDD6D1. Turuncu yalnızca butonlarda.
- Görseller okçu ve yeni 20 MMORPG asset'i.

**Kod sütunundaki işaretler:**
- **Al:** Açık kaynak kodu alınır, GSAP'a, palete ve DS'e uyarlanır.
- **Yaz:** Kod kapalı ya da ücretli; davranışını izleyip kendimiz yazarız.
- **GSAP:** Resmi demodaki teknikle sıfırdan yazarız.

## Sayfa akışı

| # | Bölüm | Ziyaretçi ne görür / ne yapar | Ana bileşen | Yedek | Kod |
|---|---|---|---|---|---|
| 0 | Loader + Hero (onaylı, kalıyor) | "Four Shadows". Başlık maskeyle satır satır açılır, arkada solgun teal ışık huzmeleri | [text-masking](https://demos.gsap.com/demo/text-masking) + [light-rays](https://reactbits.dev/backgrounds/light-rays) | [horizontal-text](https://demos.gsap.com/demo/horizontal-text/), [rolling-text](https://demos.gsap.com/demo/rolling-text/) | GSAP + Al |
| 1 | Prompt → 4 aday → seç | Prompt kendini yazar (scramble). 4 aday kaba piksel bloklardan netleşir. Film şeridinde beğenilmeyen aday çizilir, seçilen daire içine alınır | [generative-grid](https://paceui.com/components/crafts/generative-grid) + [Contact Sheet](https://kokonutui.com/docs/media/contact-sheet) + [text-scrambling](https://demos.gsap.com/demo/text-scrambling) | [card-stack](https://demos.gsap.com/demo/card-stack/) (4 aday destesi), [Image Generation Card](https://kokonutui.com/docs/ai/image-generation-card) | Yaz + GSAP |
| 2 | Paralel agent işleri (job board yerine) | Tek cümle 4 şeride ayrılır. Hatlar kendini çizer, veri paketleri akar. Her şeridin durumu nokta matris ışığıyla gösterilir, sonunda 4 sprite dolar | [Fleet şablonu](https://fleet-template-omega.vercel.app/) fikri + [DrawSVG splitPaths](https://cdpn.io/pen/debug/yLEzJNE) + [animate-along-a-path](https://demos.gsap.com/demo/animate-along-a-path/) + [Matrix](https://ui.elevenlabs.io/docs/components/matrix) | [Maze (DrawSVG)](https://cdpn.io/pen/debug/Qbjxmx), [Sub-agent Fanout](https://interfaces.show/sub-agent-fanout/) | Yaz + GSAP + Al |
| 3 | Kelimelerle düzenle + recolour | Prompt'taki kelime değişince diff görünür. İmleç geçtikçe kırmızı iksir maviye "yanar", tıpa kilitli kalır. Önce/sonra kaydırıcı | [rewrite-diff](https://reactbits.dev/micro/rewrite-diff) + [dither-veil](https://reactbits.dev/animations/dither-veil) + [image-mask-on-scroll](https://demos.gsap.com/demo/image-mask-on-scroll/) (scroll ile önce/sonra) | [compare](https://ui.aceternity.com/components/compare), [halftone-reveal](https://reactbits.dev/animations/halftone-reveal) | Al + GSAP |
| 4 | Alfa temizliği | Kenardaki başıboş pikseller kare kare dağılıp düşer, sprite temiz silüete oturur | [disintegrating-gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) fikri + [create-physics-based-effects](https://demos.gsap.com/demo/create-physics-based-effects/) | [pixel-transition](https://reactbits.dev/animations/pixel-transition) | Yaz + GSAP |
| 5 | 1:1 gerçek boyut + HD | Büyüteç sprite'ı en yakın komşu (nearest-neighbour) ölçeklemeyle büyütür. Scroll ile 32×32 sprite HD illüstrasyona (knight-hd) açılır | [Lens](https://magicui.design/docs/components/lens) + [image-sequence](https://demos.gsap.com/demo/image-sequence/) (scroll ile sprite → HD kareleri) | [softfocus şablonu](https://rbp-softfocus-template.vercel.app/) | Al + GSAP |
| 6 | Asset kütüphanesi | Uygulamada üretilmiş gibi 5–10 asset (şövalye, büyücü, sandık, iksir…) sürükle-fırlat ızgarada; kartta prompt ve boyut | [draggable-grid](https://www.originkit.dev/components/draggable-grid?preset=base) (kullanıcı seçimi) + [make-elements-draggable](https://demos.gsap.com/demo/make-elements-draggable/) (sürükle-fırlat) + [flexbox-filtering](https://demos.gsap.com/demo/flexbox-filtering/) (karakter/eşya filtresi) | [skiper73](https://skiper-ui.com/v1/skiper73) (mevcut alan) | Yaz + GSAP |
| 7 | Özellik listesi | Solda özellik hapları (Generate, Edit, Pose, Recolour, Alpha, Export); tıklanınca sağdaki sprite o özelliğe dönüşür | [skiper76](https://skiper-ui.com/v1/skiper76) (kullanıcı seçimi) | [pinned-panels-with-overscroll](https://demos.gsap.com/demo/pinned-panels-with-overscroll/), [macos-dock-effect](https://demos.gsap.com/demo/macos-dock-effect/) | Yaz + GSAP |
| 8 | Final + Download | Pointer'a tepki veren piksel gece denizi. Mıknatıslı turuncu Download butonu, tıklanınca ilerleme ve onay | [pixel-art-night](https://www.originkit.dev/components/pixel-art-night) fikri + [magnetic-button](https://demos.gsap.com/demo/magnetic-button-overwrite-modes) + [download-button](https://paceui.com/components/crafts/download-button) + [curve-swipe](https://demos.gsap.com/demo/curve-swipe/) (bölüme geçiş) | [hero-dithering](https://www.cult-ui.com/docs/components/hero-dithering) | Yaz + GSAP |
| 9 | Footer | Sayfa sonunda altta açılan sabit footer ve dev Mitr "GameArtCraft" yazısı | [Sticky Footer](https://www.fancycomponents.dev/docs/components/blocks/sticky-footer) | [footer-bounce](https://demos.gsap.com/demo/footer-bounce) | Al |
| + | Sürpriz (isteğe bağlı) | Footer'da nokta matris Pong; Download'a basınca item konfetisi (kılıç, iksir, anahtar) | [Pong bloğu](https://ui.elevenlabs.io/view/pong-01) + [Flair Cannon](https://cdpn.io/pen/debug/YzdOVbK) | [cursor-trail](https://demos.gsap.com/demo/cursor-trail/) | Al + GSAP |

## Neden bunlar

| Karar | Gerekçe |
|---|---|
| Job board yerine Fleet + DrawSVG | Kullanıcı job board'u beğenmedi. Bunda tek cümleden 4 işe dallanma görünüyor; agent akışını "görünür kıl" isteğini doğrudan karşılıyor |
| Aday üretiminde generative-grid | Görsel kaba bloklardan netleşiyor; piksel art'ın doğasına uyuyor ve gerçek sprite ile çalışır |
| Recolour'da renkli toplar yok | "AI slop" bulundu. Bunun yerine imleçle yanan dither geçişi var, palet dışı renk eklemiyor |
| Final'de çayır/taş yok | "Fazla yeşil" bulundu. Yerine gece gölü paletinde piksel deniz geliyor |
| Piksel font bileşenleri (shuffle, pixel-heading) yalnızca hareket fikri | Font kuralı gereği aynı hareketi Mitr ile yaparız |
| magicui Magic Card, orbiting circles, text-flipping-board çıktı | Kullanıcı bunları jenerik ve gereksiz buldu |

## Her bölümde ortak GSAP dili

| Teknik | Nerede |
|---|---|
| SplitText + maske ile açılan başlık ([text-masking](https://demos.gsap.com/demo/text-masking)) | Her bölüm başlığı, tek tip ölçek |
| ScrambleText ([text-scrambling](https://demos.gsap.com/demo/text-scrambling)) | Prompt satırları, durum etiketleri |
| Flip eklentisi ([flip](https://demos.gsap.com/plugin/flip/)) | Seçilen adayın yerine kayması (modal büyütme yok) |
| DrawSVG + MotionPath ([draw-a-path](https://demos.gsap.com/demo/draw-a-path)) | Agent hatları |
| Draggable + Inertia ([draggable](https://demos.gsap.com/plugin/draggable)) | Asset alanı, önce/sonra kaydırıcı |
| ScrollTrigger batch ([stagger-items-in-on-scroll](https://demos.gsap.com/demo/stagger-items-in-on-scroll)) | Izgara ve galeri açılışları |

[← İçindekiler](README.md)
