# Awwwards, rakipler ve önceki araştırmalar

`landing-inspiration.md` içindeki 1–7. tur araştırmaların tablo özeti; En iyi 30 seçim: her tablo en çok 30 satır tutar. Yalnız kaynakta geçen URL'ler kullanıldı, URL'si olmayan referanslar bağlantısız yazıldı.

## İçindekiler

- [1. Awwwards siteleri](#1-awwwards-siteleri)
- [2. Rakipler ve benzer ürünler](#2-rakipler-ve-benzer-ürünler)
- [3. İmza anları / ürün anları](#3-i̇mza-anları--ürün-anları)
- [4. Piksel ve oynanabilir teknikler](#4-piksel-ve-oynanabilir-teknikler)
- [5. Kullanıcının beğendiği referanslar](#5-kullanıcının-beğendiği-referanslar)
- [6. 21st.dev ve benzeri pazar yerleri](#6-21stdev-ve-benzeri-pazar-yerleri)
- [7. Astra / Codex konsept fikirleri](#7-astra--codex-konsept-fikirleri)
- [8. Genel dersler](#8-genel-dersler)

## 1. Awwwards siteleri

| # | Site | Ödül/kategori | Ne öğrendik (teknik/an) | Bizde nasıl kullanılır |
| --- | --- | --- | --- | --- |
| 1 | [Verdiqt](https://verdiqt.app/en) | Nominee, Kas 2026 | Noktalardan sprite toplayan loader, 000→100 sayaç, 44 px çapraz hücre silmesi | Missing-texture loader ve çapraz piksel-ızgara geçişi |
| 2 | [Grail](https://grail-app.com/) | SOTD 4 Kas 2026, Developer | Köşe "Chapter 0N" etiketi, takip eden CTA, bölüm başına palet, matter.js yığılma | Dusk→night→dawn paleti, sabit Download pill'i |
| 3 | [Paradox](https://paradox-game.io) | Nominee | Gerçek siyah kaset vuruşu (200–400 ms) sonra bitmap başlık | Loader başında kısa siyah an |
| 4 | [Basement Chronicles](https://chronicles.basement.studio/) | SOTD Kas 2023 | Tek sabit dither/scanline katmanı, yazı makinesi altyazı, segmentli HUD barı | Sahneleri birleştiren CRT-dither katmanı |
| 5 | [ZUI_OS](https://zui.ooo/) | Nominee | Boot log en ucuz inandırıcı loader; gezinen piksel maskot | `archer.png [MISSING]` boot log, bölüm çizgisinde yürüyen okçu |
| 6 | [Two26](https://two26.studio/) | SOTD, GSAP+Lenis | Tek uzun pin, dinamik `end`, scrub; `top 85%` girişler, `back.out(1.6)` pop | Tek pinli çözülme sahnesi, diğerleri tek seferlik tetikleyici |
| 7 | [Indx](https://www.indx.co) | Nominee | Piksel pencereler, kademeli hareket, "Pause motion" anahtarı | İki çizgili pencere çerçevesi, görünür hareket durdurma |
| 8 | [Garuda 2026](https://garuda2026.offwg.com/) | Honorable Mention, Kas 2026 | Kartlar halkaya dizilip patlar; loader parçaları hero zemini olur | Variant halkası → patlama (HD splash) |
| 9 | [Planetoño](https://www.planetono.space) | SOTD Mar 2026 | START kapısı ses izni; elips iris hero şekline dönüşür | Ses kapısı, wipe şekli = hero şekli |
| 10 | [Ranit.exe](https://ranit.in) | Nominee, Kas 2026 | Loader karakteri hero olur; yazı başına blip SFX; boşta ipucu | Scroll ile yürüyen okçu, "SCROLL TO PLAY" HUD |
| 11 | [Andy Reff](https://andrewreff.com/) | Nominee, Kas 2026 | Köşeye çapalı dev yüzde sayacı; oyun HUD pill'leri | HUD çipleri, köşe sayaç |
| 12 | [No Mercy Michel](https://no.merci-michel.com) | SOTD 16 Ara 2026, Developer | Yay çizen loader, dönen tek satır altyazılar, duman patlamalı kapı | Loader altına dönen esprili satırlar |
| 13 | [Lacoste Ace Breaker](https://members-play.lacoste.com/ace-breaker-rg) | SOTD Ağu 2026, Developer | Tek parlayan nesne + tek çizgi yeterli | Minimal tek-nesne loader |
| 14 | [Huxley Saga](https://www.huxleysaga.com/) | SOTD 26 Kas 2026 | Letterbox maske büyümesi, karışık harf çözülmesi, köşeli CTA | Köşeli parantez CTA, scramble nav |
| 15 | [Dumpling Delivery](https://dumplingdelivery.mailchimp.com/) | SOTD 2022 | Marka stilinde her zaman görünür "Skip Intro" pill'i | Frame 1'den görünen Skip |
| 16 | [Chande Bootcamp 2026](https://chandebootcamp.com) | SOTD+Dev, 30 Kas 2026 | Karışık boyutlu mozaik dither görsele çözülür; adım adım ilerleme | Missing-texture hücreleri mozaikle boyanır |
| 17 | [Quynh Folio](https://quynh.moe) | SOTD+Dev, 17 Ara 2026 | CRT 1 px çizgiye çöker, yırtık kenarlı bant; şeritten biri hero olur | Boot paneli→çizgi→yırtık kenar açılışı, pick animasyonu |
| 18 | [Continuance](https://continuance.ai) | SOTD+Dev, 8 Ara 2026 | Cihaz podyuma açılır, "Choose your scenario"; ENTER ile bitiş | Önce seçim, loader nesnesi sahneye dönüşür |
| 19 | [Arc's Portfolio (VHS)](https://www.arcmarumo.com) | SOTD+Dev, 29 Kas 2026 | Seçilmeyenler sönük, eğik, geri çekilir; `cubic-bezier(.16,1,.3,1)` | 4 variant: reddedilenler sahnede sönükleşir |
| 20 | [Yogi Suria: One Thread](https://ysuriadesign.co) | SOTD+Dev, 14 Ara 2026 | Sayaç 080'de gerçek yüklemeyi bekler; tek kırmızı iplik | Dürüst sayaç parkı, süreklilik çizgisi |
| 21 | [Bruno Simon portfolio](https://www.awwwards.com/sites/brunos-portfolio) | SOTM Kas 2019, SOTY 2020 | Araba sürerek gezinme, dünya = navigasyon | Dönüşüm sayfası için riskli, tek ekranlık fikir |
| 22 | [Ponpon Mania](https://ponpon-mania.com) | SOTD Eki 2025 + SOTM | İnteraktif çizgi roman, sayfa geçişleri | 4 panelli strip + tek mascot |
| 23 | [MemoryQuest](https://memoryquest.nl) | HM, Kas 2026 | Perspektifli "PRESS START", ekran çerçeveli 8 oyun satırı | "Press Generate" kabin bölümü |
| 24 | [Mosby's Files](https://mosbyfiles.com) | SOTD Ağu 2026 + Developer | CSS-only klasör sekmeleri navigasyon | Sources/Revisions klasör sekmeleri |
| 25 | [Yamê – The Molazone](https://mola-zone.com) | SOTD Eyl 2025 + Developer | Dairesel portal pencereler, Unusual Navigation | Dört stil için daire portal |
| 26 | [Aurel's Grand Theater](https://aurelienvigne.com) | SOTD May 2025 | Sesli/sessiz giriş kapısı, gizli sayfa; kullanılabilirlik 6.86 | Ses onay ritüeli, gizli bonus sprite |
| 27 | [Gary and the Endless Forest](https://play.garance.com) | SOTD Eyl 2025 | Topla-sonra-dik döngüsü, çerez duvarı | Toplanan şey sayfayı değiştirir; çerez duvarı yok |
| 28 | [One Shot: Playable Portfolio](https://www.sujankhadgi.com/) | Nominee, 2026 | Dither ışık konileri, piksel beat-'em-up | İmleç feneri, dither ışık |
| 29 | [Detective Moustachio loading game](https://www.awwwards.com/inspiration/detective-moustachio-loading-game) | Awwwards element | Piksel mini oyun loader (mekanik belirtilmemiş) | Oynanabilir loader fikri |
| 30 | [Pixel Block Entry – Logo Resolves](https://www.awwwards.com/inspiration/pixel-block-entry-logo-resolves-nightkidz-shop) | Awwwards element | Canvas pikselleşme preloader, logo çözülür | "Piksel çözülür" anına en yakın |

## 2. Rakipler ve benzer ürünler

| # | Ürün | Ne yapıyor | Landing'inden ne öğrendik |
| --- | --- | --- | --- |
| 1 | [PixelLab](https://www.pixellab.ai) | AI piksel art asset, animasyon, rotasyon, API | Tam-bleed piksel hero ve "replay" düğmesi iyi; H1 yalnız marka adı zayıf |
| 2 | [Retro Diffusion](https://www.retrodiffusion.ai) | Elle çizilmiş gibi AI piksel art, MCP/API | Pixel Fixer kaydırıcısı (760→115 piksel), Color Names duvarı, görüntü başı fiyat |
| 3 | [Scenario](https://www.scenario.com) | Oyun/yaratıcı asset platformu, model ve ajan | Sekmeli ürün sahnesi, sektör seçici, metrik başlıklı vaka; soyut başlık zayıf |
| 4 | [Ludo.ai](https://www.ludo.ai) | Oyun asset, spritesheet, 8 yön, Spine rig, CLI | Asset şeridi sahneyi kurar, "Iterate!" düzenleme zinciri, gerçek oyun duvarı |
| 5 | [Aseprite](https://www.aseprite.org) | Piksel art ve animasyon editörü | Fiil başına küçük döngü GIF duvarı; sosyal kanıt yerine 2001–2026 süre |
| 6 | [Pixelorama](https://pixelorama.org) | Açık kaynak piksel art aracı | "No generative AI was used" rozeti, tarayıcıda dene; liste düz |
| 7 | [Leonardo (game assets)](https://www.leonardo.ai/game-assets) | Oyun asset üretimi | 403 ile erişilemedi; BlueFor vaka çalışması referans alındı |
| 8 | [God Mode AI](https://godmodeai.co) | AI sprite ve animasyon üretici, Spine | "0 Users" sayacı güveni bozdu; kanıtsız üstünlük iddiaları |
| 9 | [Rosebud AI](https://www.rosebud.ai) | Prompt'tan oyun | Hero prompt kutusunun kendisi; tür kartları giriş kapısı |
| 10 | [Layer.ai](https://layer.ai) | Oyun/e-ticaret asset araç ızgarası | Sayfada cevap veren yüzen ajan paneli, "Apps" adlı iş akışları |
| 11 | [Krea](https://krea.ai) | Görsel/video üretim uygulaması | Önceden dolu canlı arama kutusu galeri olarak; "POV Rainy Arcade" gibi şablon adları |
| 12 | [Recraft](https://recraft.ai) | Stil tutarlı AI görsel/vektör | Stil seçince 15 görselin tamamı yeniden boyanır (tutarlılık kanıtı) |
| 13 | Midjourney | AI görsel üretimi | Bot duvarı, görülemedi |
| 14 | [Lospec](https://lospec.com) | Piksel art topluluğu, palet kataloğu | Palet birinci sınıf içerik, günlük etiket, günün kullanıcısı |
| 15 | [Rive](https://rive.app) | Etkileşimli animasyon ve UI aracı | Oynanabilir demo, sayfada düzenlenebilir kod oyun alanı; CTA çokluğu zayıf |
| 16 | [Spline](https://spline.design) | 3D tasarım aracı | "Make your own" örnek sahneyi prompt'la editörde açar |
| 17 | [Jitter](https://jitter.video) | Hareket tasarım aracı | Yazarlı açılabilir şablonlar, sürüm notları kapanış karosu |
| 18 | [Cascadeur](https://cascadeur.com) | Fizik tabanlı animasyon | İndirme sonrası "Thanks for downloading" öğretici paneli, geri bildirim isteği |
| 19 | [Meshy](https://meshy.ai) | Metinden/görselden 3D | PBR kanal değiştirici, yazdırılabilirlik teşhis paneli, örnek görsellerle hero |
| 20 | Tripo3d | AI 3D üretimi | 403, görülemedi |
| 21 | [Kaedim](https://kaedim3d.com) | Referanstan 3D model | Sahte inceleme konuşması hero kanıtı, scroll ile dizi kareleri |
| 22 | [Playground](https://playgroundai.com) | Şablonlu AI tasarım | Her örnek yanında "Try this prompt" |
| 23 | [Ideogram](https://ideogram.ai) | AI görsel, metin-in-görsel | Küçük tek amaçlı "uygulamalar" kataloğu |
| 24 | Inworld | AI karakter altyapısı | Ajanlara yönelik metin sayfası döndü, kullanılamadı |

## 3. İmza anları / ürün anları

| # | Kaynak | An | Bizde karşılığı |
| --- | --- | --- | --- |
| 1 | [Linear](https://linear.app) | Numaralı yöntem dizini, tarih gruplu changelog, CSS scroll-timeline | Piksel içindekiler ve yama notları tahtası |
| 2 | [Raycast](https://www.raycast.com) | Gerçek ekran klavyesi, "scratch" yazınca açılan snippet | Gerçekten yazılan prompt klavyesi, Enter ile Generate |
| 3 | [Warp](https://www.warp.dev) | Canlı iş ızgarası, sürüklenebilir blueprint grafiği, scrub zaman çizelgesi | Sprite fabrikası iş ızgarası, 4 durumlu hücreler |
| 4 | [Arc](https://arc.net) | "Dial to 11" yoğunluk düğmesi, imza duvarı | Palet/dither yoğunluğu piksel düğmesi, sprite imza defteri |
| 5 | [Teenage Engineering](https://teenage.engineering) | 25 kabartmalı kapı advent takvimi, çift boy son kapı | Kilitli yetenek karoları, 6 karelik kapı açılışı |
| 6 | [Playdate](https://play.date) | Krank kadranı, yansıtıcı ekran saat modu, 110 ms stagger oyun ızgarası | Dönüş kadranı, 8 sn boşta 1-bit bekleme modu |
| 7 | [Panic](https://panic.com) | Eğik bölüm dikişleri, 16/32 px spritesheet | Bölümler arası eğik ayırıcı |
| 8 | [Stripe Sessions](https://stripesessions.com) | 3D coverflow konuşmacı karuseli | "Dört variant" coverflow, seçilen back.out ile öne çıkar |
| 9 | [Family](https://family.co) | İşlem durumu morph (Analyzing→Safe), sekmeli telefon demoları | Queued→Generating→Approved iş çipi |
| 10 | [Apple](https://www.apple.com) | Başlangıç/bitiş kareli sekans, sticky yerel nav, "Currently viewing" | Sekmeli demo, Draft vs Approved karşılaştırma |
| 11 | [PICO-8](https://www.lexaloffle.com/pico-8.php) | Kısıt listesi, "dosya görsel olarak kartuş" | Kısıtlar (32×32, 16 renk) listesi, PNG kartuşu |
| 12 | [Aseprite](https://www.aseprite.org) | Fiil başına döngü GIF'ler | 12 küçük canvas hover mikro döngüsü |
| 13 | [Ludo.ai](https://www.ludo.ai) | Hero asset çipleri oyun sahnesini kurar | Asset şeridi → canlı sahne |
| 14 | [Retro Diffusion](https://www.retrodiffusion.ai) | Pixel Art Fixer kaydırıcısı, 31.937 renkli duvar | Alpha cleanup/pixel fixer kaydırıcısı, ölçek gösterisi |
| 15 | [Recraft](https://recraft.ai) | Stil seç → 15 görsel birden yeniden boyanır | Tek palet, tüm sprite ızgarası yeniden boyanır |
| 16 | [Krea](https://krea.ai) | Önceden dolu arama kutusu galeri olarak | "Try this prompt" çipleri hero'yu doldurur |
| 17 | [Layer.ai](https://layer.ai) | Yüzen ajan paneli "Make one like this" | Sayfada cevap veren küçük ajan |
| 18 | [Rive](https://rive.app) | AnimaScript düzenlenebilir canlı oyun alanı | Sayfada "kapağı yeşil yap" mini editör |
| 19 | [Spline](https://spline.design) | "Make your own" ile örnek prompt hazır açılır | Örnekten prompt kutusuna aktarım |
| 20 | [PixelLab](https://www.pixellab.ai) | Tam-bleed piksel hero, oyun içi üretilen hareket "replay" | Ürün çıktısı zemin olarak, tekrar oynat düğmesi |
| 21 | [Spritefolio](https://amused-series-715320.framer.app/) | Gündüz/gece lens, blockout→lit kaydırıcı, palet laboratuvarı (480 ms ordered dither) | Palet lab recolor, önce/sonra kaydırıcı |
| 22 | [Press Start](https://press-start-template.framer.website/) | Hero oynanabilir koşucu (attract mode), zemin footer | Scroll'suz canlı hero, footer zemin katmanı |
| 23 | [RetroWorld](https://glorious-recipient-296386.framer.app/) | `BOOT_SEQUENCE.EXE` boot log penceresi, 5.8 sn tween | Doku çözümleme log satırlı loader |
| 24 | [Nudgely (Mobile App Website)](https://slight-train-797942.framer.app/) | Saat rakamları dönen loader; aynı saat hero'da tekrar | Loader değerinin ilk durumda taşınması |
| 25 | [Pixel Block](https://pixel-block.framer.website/) | "Loading soon" çubuğu, gece modu, Stars 0/3 sayaç | Hero meta çubuğu ve toplama sayacı |
| 26 | [Spawnpoint (Voidrunners)](https://miraculous-storm-116960.framer.app/) | HUD kırpma işaretleri, tehlike şeridi, dev kapanış tipografisi | HUD çerçevesi, sert bölüm bandı |
| 27 | [Game Over](https://game-over.framer.website/) | Slot makinesi "Pull the lever", ofset gölgeli çerçeve | Gizemli kartuş çekme etkileşimi |
| 28 | [Aftertrail (Mileo)](https://aftertrail.framer.website/) | Hero çipleri sahneyi değiştirir, QR + mağaza düğmeleri | Hero kontrolü bölümleri değiştirir, QR indirme |
| 29 | [Afterscroll Motion](https://afterscroll.framer.website/) | Dağınık kartlar halka/ızgaraya toplanır, 01/07 sayaç | Dağınık missing-texture → dolu |
| 30 | [Arcloom](https://arcloom.framer.website) | 2 sn altı metin loader, eğri arc galeri | Kısa split-line loader |

## 4. Piksel ve oynanabilir teknikler

| # | Teknik | Kaynak | Nasıl çalışır | Bizde nerede |
| --- | --- | --- | --- | --- |
| 1 | Nokta-sprite loader | Verdiqt | Seed'li karışık sıra, önbellekli glow daire, 5 adım nicemleme | Loader: üç sprite noktalardan toplanır |
| 2 | Çapraz piksel-ızgara silmesi | Verdiqt | 44 px hücre, gecikme `x*.44 + y*.07 + gürültü`, `clearRect` | Bölüm ve loader geçişi |
| 3 | Harf→piksel parçacık | Verdiqt + [ICS Media](https://ics.media/en/entry/221216/) | SplitText kutuları, `getImageData` bir kez, tek progress tween | Prompt harfleri kutuya akar |
| 4 | Gürültü eşikli çözülme | [Codrops Gommage](https://tympanus.net/codrops/2026/01/28/webgpu-gommage-effect-dissolving-msdf-text-into-dust-and-petals-with-three-js-tsl/) | Glif başına noise < progress ise dağılır | Harfler pikselle erir (CPU canvas) |
| 5 | Ordered 4×4 dither paletle geçiş | Spritefolio palet lab | 16 nicemli adım, kaynak/hedef piksel seçimi, 480 ms | Recolor ve asset geçişi |
| 6 | Mixed-size mozaik çözülme | Chande | 24→12→6 px bloklar görsele çözülür | Checker hücreleri boyalı piksele |
| 7 | CRT çizgi + yırtık kenar wipe | Quynh | Dikey 1 px çizgiye çökme, gürültülü kenarlı bant | Boot panelinden hero'ya |
| 8 | Organik blob maske | Daddy Yankee | Pikselli kenarlı bulut eski görseli yer | Tek kısa blob beat |
| 9 | Radyal ızgara açılışı | Loopsii | Hücre 34, uzaklık+gürültü gecikmesi, canvas ile yeniden kurulur | Cleanup, 4 aday geçişi |
| 10 | Daire clip-path iris | ZIRKA | `circle(0%)→circle(150%)`, 2.2 sn `power4.inOut` | HD görsel açılışı |
| 11 | PixelTransition / PixelSwap | [React Bits](https://reactbits.dev) | Kapla-değiştir ya da karo karo yer değiştir, desen sıraları | Düzenleme/pose değişimi |
| 12 | Dither Reveal shader | Originkit `dither-reveal` | Prosedürel Bayer2/4/8, imleç dairesinde renk | Gri taslak→renkli sprite |
| 13 | Floyd–Steinberg parçacık alanı | Componentry `dithered-logo` | Hata yayılımı ile nokta alanı | "AI düşünüyor" gürültü hali |
| 14 | Mozaikten netleşen üretim | SmoothUI Image Generation Panel | 16–48 px mozaik katman, 1.35 üstel keskinleşme, tarama çizgisi | 4 adayın üretim anı |
| 15 | Quadtree üretim ızgarası | paceui Generative Grid | Özyinelemeli bölme, kenar çizimi, bulanıklık 14→0 | Üretim anı görseli |
| 16 | Piksel izi (canvas) | fancycomponents Pixel Trail | Hücre başına alfa sönümü, dirty flag | Download bandı arka planı |
| 17 | Pixel Flow Field | SmoothUI | Görsel hücrelere örneklenir, noise akışı, dağıl-yeniden birleş | Hero okçu birleşir, potion'a dağılır |
| 18 | Normal map'li fener imleç | normalmap.js, Phaser Light2D | Işık yönü ile dot(n,L), 4 banda nicemleme | İmleç feneri ile aydınlanan okçu |
| 19 | Palet LUT ile yeniden boyama | Efecto / Pixelcore | R kanalında indeks, 16×1 doku, iki satır karışımı | Gün batımı/gece/biyom paleti |
| 20 | Sprite stacking | Codrops Discover sprite-stacking | 15–36 dilim, dilim başına 1 px yukarı, nearest | Potion/sandık döner masa |
| 21 | Piksel yağmur + su birikintisi yansıması | budgetpixel rehberi | 1×3 px damla, yansıma satırı ±1 px kayması | Hava durumu anahtarı |
| 22 | Düşen kum simülasyonu | sandspiel / sands-of-rust | Margolus 2×2 blok hücresel otomat | İksir simya oyuncağı |
| 23 | Sprite'ın pikselleri fiziğe dökülür | genel teknik | ImageData → parçacık, zemin sekmesi, GSAP ile geri toplanır | "Approve" jesti |
| 24 | Scroll ile spritesheet kare indeksi | ScrollTrigger scrub | `frame = round(progress*(N-1))` | Scroll okçuyu yürütür |
| 25 | Piksel-snap hareket | Pixelcore, GSAP `steps()`/`snap` | Float tween, render `Math.round`, 12 fps tutuş | Tüm sayfa hareket sözleşmesi |
| 26 | Sonsuz sarılan asset ızgarası | skiper73 (GSAP Observer) | quickTo 1.5 sn `power4`, yarı boyutta sarma | Asset tablosu |
| 27 | Dairesel mozaik maske (7×7) | [Osmo Pixelated Image Reveal](https://codepen.io/osmosupply/pen/OJKjWNz?anon=true&view=pen) | Rastgele blok kaplama 300 ms, görsel değişir, bloklar açılır | Kart içi asset değişimi |
| 28 | Düşük çözünürlükten keskinleşen yükleme | [Codrops on-scroll pixelated loading](https://tympanus.net/codrops/2023/05/24/on-scroll-pixelated-image-loading-effect/) | Smoothing kapalı büyütme, örnekleme çözünürlüğü artar | Sprite için yazar çözünürlüğünde dur |
| 29 | UFO neden-bekleme-sonuç zinciri | [Amelia Simpson 404](https://ameliarsimpson.com/404) | Tek GSAP zaman çizelgesi | Okunur sebep-sonuç ritmi |
| 30 | Dithering shader (Bayer eşikleri) | [Codrops dithering](https://tympanus.net/codrops/2025/06/04/building-a-real-time-dithering-shader/) | 4×4 Bayer, 1/17–16/17, `pixelSize` ile UV yuvarlama | Üretim sonucu açılışı |

## 5. Kullanıcının beğendiği referanslar

| # | Referans | Neden beğenildi / kullanıcı notu | Durum |
| --- | --- | --- | --- |
| 1 | [ui-layouts Image Reveal](https://www.ui-layouts.com/components/image-reveal) | İmleci izleyen görsel listesi (300×220, yay 150/15/0.1) | Kullanıldı (asset alanı); listede de önerildi |
| 2 | [skiper73](https://skiper-ui.com/v1/skiper73) | Dört yöne sonsuz sürüklenen asset alanı ("serbest gez") | Kullanıldı (asset alanı, beğenildi) |
| 3 | [skiper76](https://skiper-ui.com/v1/skiper76) | Tıklayınca karta açılan hap, değişen nesne (özellik listesi) | Bekliyor |
| 4 | [skiper29](https://skiper-ui.com/v1/skiper29) | Dev yazı altında tam ekran görsel, scroll'da küçülüp zıt zoom | Bekliyor |
| 5 | [skiper6](https://skiper-ui.com/v1/skiper6) | Küçük görsellerde hover, dev yazı değişir (centre-out stagger) | Bekliyor |
| 6 | [skiper83](https://skiper-ui.com/v1/skiper83) | @-bahsli çip'li prompt girişi (dönüş kaldırılır) | Bekliyor |
| 7 | [skiper85](https://skiper-ui.com/v1/skiper85) | Düşünme durumlu prompt kutusu, shimmer metin | Bekliyor |
| 8 | [fancycomponents Pixel Trail](https://www.fancycomponents.dev/docs/components/background/pixel-trail) | 20 px hücre, 500 ms sönüm | Bekliyor |
| 9 | [fancycomponents Parallax Floating](https://www.fancycomponents.dev/docs/components/image/parallax-floating) | Download çevresinde derinlikli süzülen görseller (lerp 0.05) | Kullanıldı (final), final yeniden yapılacak |
| 10 | [cult-ui Dynamic Island](https://www.cult-ui.com/docs/components/dynamic-island) | Boyut değiştiren prompt hapı (yay 400/30) | Alternatif 2'de kullanıldı, silindi |
| 11 | [Originkit Voxel Sunset Meadow](https://www.originkit.dev/components/still-sunset-meadow?preset=base) | Voksel çayır, imleçle ayrılan çimen (three.js: Tech Stack dışı) | Kullanıldı (final çayırı), reddedildi: fazla yeşil |
| 12 | [fancycomponents Sticky Footer](https://www.fancycomponents.dev/docs/components/blocks/sticky-footer) | Kullanıcı seçimi (Tur 7) | Planda (13-onerilen: footer) |
| 13 | [fancycomponents Pixelate SVG Filter](https://www.fancycomponents.dev/docs/components/filter/pixelate-svg-filter) | Seçildi; Safari'de çalışmıyor, Canvas ile yapılmalı | Bekliyor |
| 14 | [fancycomponents Box Carousel](https://www.fancycomponents.dev/docs/components/carousel/box-carousel) | Tur 7 görsel incelemede seçildi | Bekliyor |
| 15 | [fancycomponents Marquee Along SVG Path](https://www.fancycomponents.dev/docs/components/blocks/marquee-along-svg-path) | Tur 7'de seçildi | Bekliyor |
| 16 | [ui-layouts Team Section](https://www.ui-layouts.com/blocks/team-section) | Kemer portreler; sprite kadrosu olarak yeniden yapılabilir (Pro) | Bekliyor |
| 17 | [magicui Pixel Image](https://magicui.design/docs/components/pixel-image) | Tur 7 ücretsiz seçim, rastgele karo açılışı | Bekliyor |
| 18 | [magicui Dither](https://magicui.design/docs/components/dither) | Tur 7 ücretsiz seçim, Bayer nokta alanı | Bekliyor |
| 19 | [skiper5](https://skiper-ui.com/v1/skiper5) | Sonsuz sarılan sürüklenebilir ikon ızgarası | Bekliyor |
| 20 | [skiper84](https://skiper-ui.com/v1/skiper84) | Prompt → "Generating…" | Bekliyor |
| 21 | [skiper12](https://skiper-ui.com/v1/skiper12) | WebGL sıvı imleç izi | Bekliyor |
| 22 | [skiper39](https://skiper-ui.com/v1/skiper39) | Canvas kalabalık (ücretsiz) | Bekliyor |
| 23 | [skiper36](https://skiper-ui.com/v1/skiper36) | İzometrik ızgaraya küp yerleştirme | Bekliyor |
| 24 | [skiper18](https://skiper-ui.com/v1/skiper18) | İmleç izinde çıkartmalar | Bekliyor |
| 25 | [skiper19](https://skiper-ui.com/v1/skiper19) | Scroll ile çizilen çizgi (ücretsiz) | Bekliyor |
| 26 | [skiper33](https://skiper-ui.com/v1/skiper33) | Bulanıklıktan yükselen perspektif ızgara | Bekliyor |
| 27 | [skiper32](https://skiper-ui.com/v1/skiper32) | Scroll ile toplanan kareler | Bekliyor |
| 28 | [skiper79](https://skiper-ui.com/v1/skiper79) | Dev başlık etrafında kayan görseller | Bekliyor |
| 29 | [skiper30](https://skiper-ui.com/v1/skiper30) | Paralaks sütun galeri (ücretsiz) | Bekliyor |
| 30 | [skiper54](https://skiper-ui.com/v1/skiper54) | Clip-path karusel (ücretsiz) | Bekliyor |

## 6. 21st.dev ve benzeri pazar yerleri

| # | Bileşen | Kaynak | Not |
| --- | --- | --- | --- |
| 1 | Pixel Flow Field | [SmoothUI](https://smoothui.dev/r/pixel-flow-field.json) | Kaynak okundu; hero okçu hücrelerden kurulur, M maliyet |
| 2 | Image Generation Panel | [SmoothUI](https://smoothui.dev/r/image-generation-panel.json) | Mozaikten keskine 2×2 üretim, S–M |
| 3 | Arcade Pixel | [SmoothUI](https://smoothui.dev/r/arcade-pixel.json) | Noktalı matris kayan yazı, 5×7 font, M |
| 4 | Pixel Brush Canvas | [SmoothUI](https://smoothui.dev/r/pixel-brush-canvas.json) | Çalışan 16×16 piksel editörü, 50 adım geri al |
| 5 | Agent Avatar | [SmoothUI](https://smoothui.dev/r/agent-avatar.json) | Tohumdan 6×6 piksel avatar, S |
| 6 | Dither Image | [SmoothUI](https://smoothui.dev/r/dither-image.json) | Bayer 8×8 / Atkinson, S–M |
| 7 | Hover Image List | [SmoothUI](https://smoothui.dev/r/hover-image-list.json) | Yay 260/26, skew 0.12; 21st'te de var |
| 8 | Cursor Image Trail | [SmoothUI](https://smoothui.dev/r/cursor-image-trail.json) | Havuz 12, 90 px'te bir damga, 700 ms ömür |
| 9 | Orbital Image Wheel | [SmoothUI](https://smoothui.dev/r/orbital-image-wheel.json) | Momentum 0.94, 250 ms yakalama |
| 10 | Time Machine Stack | [SmoothUI](https://smoothui.dev/r/time-machine-stack.json) | Kart yığını; revizyon geçmişi için |
| 11 | Shader Reveal Transition | [SmoothUI](https://smoothui.dev/r/shader-reveal-transition.json) | 8 shader varyantı, M |
| 12 | Pixel Image | [shadcn.io](https://www.shadcn.io/ui/pixel-image.md) | Rastgele karo, önce gri sonra renkli; kaynak hesap ister |
| 13 | Canvas (düğüm ve kenar) | [shadcn.io](https://www.shadcn.io/ui/canvas.md) | Pan/zoom proje tahtası; kaynak kapalı |
| 14 | Fireflies Background | [shadcn.io](https://www.shadcn.io/background/fireflies.md) | Mint noktalı ateş böceği, WebGL2, hareket azaltmada tek kare |
| 15 | God Rays, Water, Image Dithering | [Paper Shaders](https://shaders.paper.design/god-rays) | Apache-2.0, sürümü sabitle (0.0.84) |
| 16 | Pixelated Image Reveal (soralabs) | [21st.dev](https://21st.dev/community/components/soralabs/pixelated-image-reveal/default) | Hover'da rastgele piksel ızgarasıyla ikinci görsel (yalnız açıklama) |
| 17 | Sticker Trail (reacthive) | [21st.dev](https://21st.dev/community/components/reacthive/sticker-trail/default) | Damga bırakır, boşta kendi çizer |
| 18 | Infinite Gallery (reacthive) | [21st.dev](https://21st.dev/community/components/reacthive/infinite-gallery/default) | Her yöne sürüklenen sprite alanı |
| 19 | Meadow Rise Footer (kedhareswer) | [21st.dev](https://21st.dev/community/components/kedhareswer/meadow-rise-footer/default) | Canvas çizimli tepeler, download CTA; dither tepe varyantı |
| 20 | Aquarium Prompt (Nexus UI) | 21st.dev | Piksel akvaryum prompt'u: balıklar yazarken kalır, gönderince kutuya yüzer |
| 21 | Handoff Beam (isaiahbjork) | 21st.dev | Prompt kenar ışığı, 4 durum; S–M |
| 22 | AI Agent Pipeline (dani_0212bfb0) | 21st.dev | Fan-out + kayan log; "prompt, plan, paint, review, export" |
| 23 | Agent Trace (n1m4mz) | 21st.dev | Oynatma çubuklu ajan zaman çizelgesi |
| 24 | Hover Expand Gallery, Expanding Cards | 21st.dev | Tıkla-genişle özellik kartları, saf CSS/Flip |
| 25 | Multiplane Scroll Hero (automateflows) | 21st.dev | GSAP ScrollTrigger ile altı katman, tek GSAP-yerel sahne |
| 26 | Tideline CTA (ham7a311) | 21st.dev | Gelgit yükselir, düğme su çizgisinde |
| 27 | Sticky Portal Reveal (reacthive) | 21st.dev | Harfin sayacına zoom, M |
| 28 | Pet Cursor, Silk Spider Cursor | 21st.dev | Piksel yaratık imleç; örümcek three.js (ağır) |
| 29 | motion.dev örnekleri | [motion.dev/examples](https://motion.dev/examples) | Kaynak Motion+ (ücretli); yalnız isim listesi |
| 30 | Osmo Vault | osmo.supply | GSAP-yerel (radyal kart, burn geçiş); üyelik |

## 7. Astra / Codex konsept fikirleri

| # | Konsept | Özeti | Durum |
| --- | --- | --- | --- |
| 1 | Leave a hole in the world (Build A+1) | Orman tamam, bir okçu şeklinde delik; export'ta açılış dolu halle tekrar oynar | Tur 3 omurga önerisi |
| 2 | A · The missing ink ★ | Sayaç rakamları dünyaya pencere olur, okçu şeklinde negatif boşluk kalır | Önerildi (★) |
| 3 | B · The world on a bowstring | Dev piksel yay, ok mili ilerleme çubuğu, serbest bırakınca orman açılır | Alternatif |
| 4 | C · The last tile | 10×10 minyatür orman spiral dolar, son karo magenta | Alternatif |
| 5 | Four shadows ★ | Generate → 4 stilde okçu aynı zemin çizgisinde; seçilen merkeze zıplar | Önerildi (★) |
| 6 | The four seasons of one clearing | Aynı manzaranın 4 dikey kesiti, her kesitte bir okçu | Alternatif |
| 7 | Reflections first | Göl yansıması 4 adayı önceden gösterir; seçilen taşa çıkar | Alternatif; Tur 6 A'ya dönüştü |
| 8 | Sanat komisyonu | Orman 480×270, 4 stil 32×32 okçu, potion, HD 2048; prompt'lar hazır | Prompt'lar yazıldı |
| 9 | Payoff 1: disappearing string | Büyük adaylar yanında 1:1 ikizler, kaybolan yay kirişi | Öneri |
| 10 | Payoff 2: heat reaches the trees | Oklar yanar, iki kare sonra yapraklar tutuşur | Öneri |
| 11 | Payoff 3: the pose remembers | Eski okçu soluk silüet olarak kalır, yeni pose üstünden geçer | Öneri |
| 12 | Payoff 4: a cork worth saving | Kırmızı seçim mantarı yakalar, korunur; kilitli palet | Öneri |
| 13 | Payoff 5: the undo that matters | Eşik fazla artar kiriş gider; tek piksel 2×2 bölünür | Öneri |
| 14 | Payoff 6: inventory has a memory | Onaylı revizyon izlenir, kaynak ve pose dalına bağlanır | Öneri |
| 15 | Payoff 7: the opening gets its ending | HD'den onaylı piksele dön, açılış maskesi okçuyla yeniden oynar | Öneri |
| 16 | Tur 6 A · The reflection gets there first | Gölde sonraki sürüm önce görünür; 8 bölüm, tek büyük sinematik hareket | **Önerilen (Build A)** |
| 17 | Tur 6 B · The sentence is the scenery | Dev düzenlenebilir brief, her fiil kendi talimatını gerçekleştirir | Tipografi kampanyası için güçlü |
| 18 | Tur 6 C · Take this PNG apart | Önce dosyayı ver, sonra kararları parçala | Geliştiriciye hızlı; duygusal payoff erken |
| 19 | Sürpriz: delayed blink / caret has gravity / wake you can count | Yansıma bir tık sonra göz kırpar; caret'e meyleden ışıklar; geçilen piksel kadar iz | 15 bağımsız sürprizden |
| 20 | Sürpriz: cork refuses / bowstring test / last rejected pixel | Korumalı swatch çizgiyi büker; mint nokta kirişi gezer; son halo pikseli | 2–3 tanesi seçilecek |
| 21 | Sürpriz: actual-size comma / 404 at 1:1 / footer at low tide | Virgül yanında 32×32; boş çerçevede minik okçu; ayna taşlarda stil | 2–3 tanesi seçilecek |
| 22 | Sürpriz: two kinds of quiet / chord with a missing note | Onay ve önizleme için iki nota, her iş bir nota | Ses isteğe bağlı |
| 23 | Tur 1 sentez imza anları (10 an) | Boot log, canlı hero, kelimeler piksele, 1:1, yanan kelimeler, red→blue, eşik kaydırıcısı, envanter, HD splash, save game | Senaryo omurgası |

## 8. Genel dersler

| # | Ders | Kaynak tur |
| --- | --- | --- |
| 1 | Loader dünyanın kendisi olmalı (nokta-sprite, kart, boot log), ilerleme çubuğu değil | 1, 2 |
| 2 | Loader'ın son karesi hero'nun ilk karesi: nesne nav'a uçar, fade-to-white yok | 2, 3 |
| 3 | İlk ziyaret + atlanabilir + `#loader=off` + reduced-motion anında bitiş standart cila | 1, 2 |
| 4 | Loader hedefi ≤2 sn, tavan 2.5 sn (LCP); hero metni ve CTA loader'ı beklemez | 1 |
| 5 | Sayaç dürüst olmalı: gerçek yükleme için 080'de parkla, `min(gerçek, animasyon)` | 3, 1 |
| 6 | Atlama düğmesi frame 1'den görünür ve marka stilinde olmalı | 2 |
| 7 | Düzgün dikdörtgen wipe yerine yırtık kenar, blob veya karışık boyutlu mozaik | 3 |
| 8 | Reddedilen seçenekler sahnede sönük/eğik/geri çekilmiş kalır, çıkıp gitmez | 3 |
| 9 | Her piksel tarzı kazanan: tek vurgu rengi + koyu + krem; gökkuşağı yok | 3 |
| 10 | Sabit tek doku (dither/scanline/grenaj) palet değişse de sayfayı birleştirir | 1, 2 |
| 11 | Mono mikro etiketler (HUD, sayaç) pikseli "tasarlanmış" gösterir | 3 |
| 12 | Kalıcı oyun HUD'u: ses, gündüz/gece, atla, köşe sayaç, "Pause motion" | 2 |
| 13 | Ses yalnız kapı veya anahtar arkasında, varsayılan kapalı | 2 |
| 14 | Her bölüm farklı etkileşim tipi; tek pin+scrub en fazla bir kez | 4 |
| 15 | Rakip kanıtı en güçlü: yan yana/etkileşimli artefakt (Pixel Fixer, oynanabilir demo); zayıf: kanıtsız üstünlük | 1, 6 |
| 16 | Sahte sayaç/logo yok ("0 Users" güveni bozar); kanıt = gerçek ölçülü PNG | 1 |
| 17 | Gerçek hedef boyutta aday, kendi ChatGPT planı, yerel kütüphane, kontrol edilmiş PNG: rakiplerde olmayan farklar | 1 |
| 18 | Platform gereksinimi düğmenin yanında; "Windows soon" tıklanamaz metin | 1 |
| 19 | Mobil/azaltılmış hareket: pin yok, alt alta statik kareler | 1 |
| 20 | Pin ve scrub'ı yalnız ürün işlevini adım adım gösteriyorsa kullan (NN/g scrolljacking) | 1 |
| 21 | Piksel netliği: `steps()`, tam sayı snap, `image-rendering: pixelated`, tam sayı ölçek | 1 |
| 22 | Canvas 2D + tek progress tween, DOM'da piksel başına eleman yok | 1 |
| 23 | Reddedildi: ScrollSmoother, Pixi/Easel, wheel hijack (kayan Observer yalnız sınırlı widget) | 1 |
| 24 | Reddedildi: three.js bağımlılığı (Tech Stack dışı); Canvas/katmanlı alternatif | 5, 6 |
| 25 | Reddedildi: SVG pikselleme filtresi (Safari, CPU ağır) → Canvas `drawImage` | 4, 7 |
| 26 | Reddedildi: Walkman 8 sn bekleme ve Chande 6 sn gibi uzun loader; Aurel'in gizlenen içeriği | 3, 6 |
| 27 | Reddedildi: çerez duvarı, gizli içerik bulmacası; çekirdek içerik gizlenmez | 6 |
| 28 | Kullanıcı kuralı: döndürülmüş kart/etiket yok; turuncu yalnız aksiyon düğmesinde | 5 |
| 29 | Landing'de uygulama UI kopyası ve gerçek AI isteği yok; sahne "etiketli gösterim" | 6 |
| 30 | Pixel-art Framer şablonları mor/krem/neon yeşile kümelenir; kendi paletimizi seç | 1 |

[← İçindekiler](README.md)
