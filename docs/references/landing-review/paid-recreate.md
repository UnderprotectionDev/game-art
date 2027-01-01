# Ücretli bileşenlerin canlı incelemesi: sıfırdan yeniden yapım notları

Amaç: kapalı kaynaklı bileşenlerin görünüş ve davranışını canlı sayfada ölçüp, kodlarını kopyalamadan React 19 + GSAP 3.15 + Canvas 2D ile yeniden kurmak. Aşağıdaki her satır, Playwright (Chromium, gerçek Chrome user agent, `AutomationControlled` kapalı) ile sayfayı açıp kare dizisi alarak çıkarıldı.

## Ölçüm yöntemi ve dürüst sınırlar

- Süreler başsız Chromium'da 70-900 ms aralıklı ekran görüntüsü döngüsüyle ölçüldü. Her döngü adımı 40-350 ms ek gecikme taşır. Bu yüzden süreler "yaklaşık" okunmalı (Aşağıda `~` ile işaretli). Easing "his"i kare aralığından çıkarıldı, kesin eğri değil.
- Teknik ("Canvas dither", "SVG kenar") DOM/canvas/CSS incelemesine dayanır. Kaynak kodu okunmadı. Doğrudan gözlenmeyen her şey "çıkarım" diye yazıldı.
- Kokonut UI Pro tanıtım sayfaları (`kokonutui.com/docs/pro` ve `kokonutui.com/docs/backgrounds/dither-reveal-hero`) yalnızca **statik WebP** gösteriyor (kilitli, "Unlock with Pro"). Canlı demolar ücretsiz ve girişsiz olarak `kokonutui.pro/docs/components/...` ve `kokonutui.pro/preview/...` adreslerinde açık. Kokonut maddeleri bu canlı adreslerden ölçüldü.
- Hiçbir sayfa girişin arkasında kalmadı. Çalışmayan veya erişilemeyen sayfa yok. Ayrıntılı kısıtlar ilgili maddede.

Ekran görüntüleri depoda bulunmuyor. Aşağıdaki yollar inceleme sırasındaki yerel dizine aittir. `shots/paid/`. Kare dizileri (`*-sheet.png`) soldan sağa, yukarıdan aşağıya zaman sırasıdır.

## Özet tablo

| # | Bileşen | Hedef bölüm | Zorluk | Uyum (1-5) | Tetik |
|---|---|---|---|---|---|
| 1 | [Fleet şablonu](https://fleet-template-omega.vercel.app/) | Background jobs | orta | 5 | yükleme (otomatik) |
| 2 | [Kokonut Agent Flow Hero](https://kokonutui.pro/docs/components/heroes#agent-flow-hero) | Jobs | orta | 4 | yükleme / görünür olunca |
| 3a | [Kokonut Dither Reveal Hero](https://kokonutui.pro/docs/components/heroes#dither-reveal-hero) | Pick at 32×32 | orta | 5 | yükleme |
| 3b | [Kokonut Image Generation Card](https://kokonutui.pro/preview/ai/image-generation-card) | Pick at 32×32 | düşük-orta | 5 | tıklama (Generate) |
| 4a | [Kokonut Collection Feature](https://kokonutui.pro/preview/feature/collection-feature) | Recolour | düşük | 4 | tıklama (renk noktası) |
| 4b | [Kokonut Kinetic Type Hero](https://kokonutui.pro/preview/hero/kinetic-type-hero) | Başlıklar | düşük | 2 | yükleme + imleç |
| 5 | [Aceternity Disintegrating Gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) | Alpha cleanup | orta (WebGL yerine Canvas 2D) | 4 | otomatik kayma + sürükleme |
| 6 | [ReactBits Pro Stipple Type](https://pro.reactbits.dev/docs/components/stipple-type) | Footer wordmark | yüksek | 2 | imleç / sürükleme |
| 7 | [ReactBits Pro 8-bit şablonu](https://rbp-8-bit-template.vercel.app/) | Download CTA | orta | 5 | yükleme + kaydırma |
| 8 | [ReactBits Pro Imageworks](https://rbp-imageworks-template.vercel.app/) | "Generate again" geçmişi | orta | 3 | kaydırma (scrub) |
| 9 | [ReactBits Pro Softfocus](https://rbp-softfocus-template.vercel.app/) | HD paneli | orta | 3 | kaydırma (sabitlenmiş adımlar) |
| 10 | [NyxUI footer blokları](https://nyxui.com/blocks/category/footer) | Footer | düşük | 3 | statik |
| 11 | [Skiper 76](https://skiper-ui.com/v1/skiper76) | Feature index | düşük | 3 | tıklama |
| 12 | [Tailark Quartz expandable-features](https://tailark.com/blocks/quartz/expandable-features) | Feature index | düşük | 4 | otomatik zamanlayıcı + tıklama |

---

## 1. Fleet şablonu: cümle, paralel şeritlere dağılıyor

Sayfa: <https://fleet-template-omega.vercel.app/> (Next.js, canvas yok, 46 SVG, GSAP yok).
Ekran görüntüleri: yükleme (`shots/paid/fleet/00-load.png`), kare dizisi (`shots/paid/fleet/f-sheet.png`), bitmiş hâl (`shots/paid/fleet/end-state.png`).

**Ne yapıyor.** Hero'nun altında yuvarlak köşeli büyük kart var. Üstte tek bir cümle yazı makinesi gibi karakter karakter yazılıyor (imleç çizgisi görünür, sağda `0:00` sayacı). Cümlenin dört parçası, sırayla, 2 px kalınlığında renkli alt çizgi alıyor (`under €600` pembe, `Fly after 6pm Friday` mavi, `a hotel near Ribeira with a bath` yeşil, `dinner Saturday where locals go` turuncu). Her çizgi rengi, kartın altındaki dört şerit başlığının noktasıyla aynı. Yazım bitince dört dikey şerit (Flights / Stays / Dinner / Checker) **aynı anda** çalışmaya başlıyor:

- Her şeridin başlık satırında soluk halka (spinner) dönüyor, altta durum satırı ("Waiting for the task" sonra "Searching London to Porto", "Reading the fare rules" diye değişen metin).
- Şerit gövdesinde kendi mini sahnesi var: uçuşta yay çizgisi ve uçak ucu ilerliyor, konaklamada iki kart ve "A bath, or €38 less? Ribeira in 4s" geri sayımı, akşam yemeğinde saat hapları (19:30, 20:00...), biri üstü çizilip biri seçiliyor (turuncu dolgu), kontrol şeridinde fiş kâğıdı satır satır doluyor.
- Biten şerit halkayı dolu onay işaretine çeviriyor (renk şerit rengi). Şeritler **farklı hızlarda** bitiyor (Dinner önce, Checker en son), bu "paralel ve bağımsız" hissini veriyor.
- Alt şeritte toplam `€0 → €236 → ... €512` sayıyla yukarı sayıyor, altında ilerleme çubuğu doluyor, sağdaki `Approve and book €512` düğmesi gri-pasiften aktif hâle geçiyor. Altta "This one took four agents and six seconds" ve `Replay`.

**Zamanlama (yaklaşık).** Yazma ~3.0-3.5 sn, ardından ~0.8 sn duraklama, şeritler ~4.3. sn'de başlıyor, hepsi ~6 sn içinde bitiyor (sayaç `0:05`-`0:06` gösteriyor). Tüm akış yükleme anında başlıyor, kaydırmaya bağlı değil. `Replay` yeniden başlatıyor.

**Easing hissi.** Yazı sabit tempolu, alt çizgiler sert kesilmeden ~150-200 ms içinde soldan sağa açılıyor. Durum geçişleri kısa fade. Sayaç sayıları doğrusal-yavaşlayan.

**Çıkarılan teknik.** React state makinesi (yazı makinesi + şerit başına ayrı zaman çizelgesi). Alt çizgiler `<span class="underline decoration-[2px] underline-offset-[6px]">` ile yapılmış, renk CSS değişkeniyle. Halka SVG `circle` + CSS `ring` animasyonu. Yay ve uçak SVG path. Canvas yok.

**Zorluk: orta.** Mantık basit ama dört şeritlik sahne içeriği el işi.
**Uyum: 5.** "Tek cümle → paralel arka plan işleri" bizim Background jobs anlatımının birebir karşılığı.

**Nasıl uyarlarız.**
- Cümle: "32×32 kaplan, yürüme döngüsü, sprite sheet, 4 yön" gibi oyun-varlığı istemi. Altı çizili parçalar **nane** (seçili durum) ile değil, şerit türünü ayıran dört ince tonla işaretlenir (#163D57 üstünde pale #CDD6D1 çizgi + her şeritte farklı mavi/nane tonu). Turuncu yalnızca `Download`/eylem düğmesinde kalır.
- Dört şerit: *Generate*, *Cleanup* (alpha), *Recolour*, *Export*. Şerit sahneleri 32×32 piksel ızgarası: oluşturma şeridinde piksel piksel dolan sprite, alpha şeridinde düşen pikseller vb. (Canvas 2D, `image-rendering: pixelated`).
- Yazı Atkinson Hyperlegible Mono, başlıklar Mitr. Sahte uygulama penceresi yok: kart yalnızca düz yüzey, pencere çubuğu/trafik ışığı koymayız.
- GSAP: tek `gsap.timeline()` + `TextPlugin`/elle karakter döngüsü, şeritler `timeline.add(..., "lanes+=0.12*i")` ile farklı sürelerde. `prefers-reduced-motion`: bitmiş hâli göster.

---

## 2. Kokonut Agent Flow Hero: düğüm grafiği nabzı

Canlı: <https://kokonutui.pro/docs/components/heroes#agent-flow-hero> (kilitsiz). Tanıtım sayfasındaki ([`kokonutui.com/docs/pro`](https://kokonutui.com/docs/pro)) kart statik WebP, canlı olan yukarıdaki adres.
Ekran görüntüsü: kare dizisi (`shots/paid/kokonut-agentflow/f-sheet.png`).

**Ne yapıyor.** Üstte büyük başlık ("Agents that show their work."), altında beyaz bir panel: noktalı ızgara zemin (16 px aralıklı, 0.8 px nokta), soldan sağa beş düğüm: *Trigger* → *Plan the response* → üç paralel *Tool* (Search docs, Query CRM, List charges) → *Output*. Üst çubukta `Running 0.03s ... Completed 5.30s`, `Pause`, `Replay`. Altta ayrıntı paneli ve Gantt benzeri *Trace*: her adım için çubuk, dikey bir oynatma kafası sağa kayıyor.

- Çalışan düğüm: ikon dolgulu hâle geçiyor, sol altta "Running..." ve kenarın dibinde ince ilerleme çizgisi, sağ üstte dönen halka.
- Düğümler arası bezier kenarda **küçük nokta (nabız)** soldan sağa akıyor, hedef düğüm tetikleniyor.
- Plan düğümü bitince üç araç düğümü **aynı anda** başlıyor (fan-out), her biri kendi hızında yeşil onay ile bitiyor (84 ms, 312 ms, 640 ms gibi gerçekçi etiketler). Üç biten düğüm *Draft reply*'ı tetikliyor.
- Kenar çizgileri 300 ms renk geçişiyle nötr gri → aktif tona dönüyor (`transition-colors duration-300`).
- Trace çubukları düğüm çalışırken büyüyor, bitince tam uzunlukta kalıyor. Sonda `Tokens 2,184 · Cost $0.0041` belirip duruyor.

**Zamanlama.** Başlangıç yüklemede. Toplam ~5.3 sn: Trigger ~1 sn, Plan ~1.2 sn, paralel araçlar ~1.5 sn, Output ~0.8 sn. Sonra `Completed` durumunda duruyor, `Replay` ile yeniden.

**Çıkarılan teknik.** SVG zemin (`<pattern>` noktaları) + `<path>` bezier kenarlar (7 path), düğümler DOM kartları, ilerleme/spinner CSS (`spin`, `pulse` keyframe), nabız noktasını yol boyunca ilerleten JS (animasyon `getAnimations` listesinde yalnızca `pulse` ve `spin` var, yani nokta CSS değil büyük olasılıkla rAF/Motion ile `getPointAtLength`). Sayfada 2 canvas var ama bu bölümün kenarları SVG.

**Zorluk: orta.** **Uyum: 4.** Fleet'in şerit yaklaşımına alternatif/tamamlayıcı: fan-out + paralel bitiş çok iyi, ama düğüm grafiği "fake app" hissine yaklaşabilir.

**Nasıl uyarlarız.** Düğümler yerine iş türleri (Generate → Cleanup → Recolour → Export). Panel yüzeyi #122D3D, kenarlar #163D57, nabız noktası pale #CDD6D1, biten düğüm onayı nane. Kenar rotası dik açılı (piksel ızgarasına oturan basamaklı çizgi) olursa pikselli kimliğe uyar. Üst çubuk/Replay/Pause "sahte pencere" olmasın diye atılır, yalnızca tek `Replay` metin düğmesi kalır. GSAP `MotionPathPlugin` ile nabız, `DrawSVGPlugin` ile kenar çizimi.

---

## 3a. Kokonut Dither Reveal Hero: dither'dan görüntüye

Canlı: <https://kokonutui.pro/docs/components/heroes#dither-reveal-hero>. `kokonutui.com/docs/backgrounds/dither-reveal-hero` sayfası **kilitli ve statik** (peek görseli, `Unlock with Pro`), orada hareket yok.
Ekran görüntüsü: kare dizisi (`shots/paid/kokonut-dither/f-sheet.png`).

**Ne yapıyor.** Sol: "Type it. Watch it develop." Sağ: istem kutusu, içinde istem yazı makinesiyle yazılıyor ("A low sun over still water, three folded ridges, ink on paper"). Altında kare bir tuval: görüntü **aynı anda** kaba dither'dan çözülüyor. Alt şeritte `step 24/36 ... done 36/36` sayacı, ilerleme çizgisi ve `seed 48213`.

Kare dizisinden aşamalar:
1. ~0 ms: iri (~28 px) siyah-beyaz dama/Bayer hücreleri, turuncu güneş zaten iri kare bloklar.
2. ~0.5 sn: hücreler yarıya iniyor (~14 px), dağ kuşakları seçilmeye başlıyor.
3. ~1.0-1.5 sn: ince Bayer deseni (~4-6 px), gri tonlar belirginleşiyor.
4. ~2.2 sn: dither tamamen eriyor, yumuşak gri tonlamalı görüntü, güneş turuncu. Sayaç `done 36/36`.

**Çıkarılan teknik.** Canvas 2D. Hedef görüntü (bu örnekte çizilmiş sahne) bir ofscreen canvas'ta; her "adımda" hücre boyutu küçülüyor (≈ 32 → 16 → 8 → 4 → 1 px), her hücrede parlaklık, 4×4 Bayer eşik matrisiyle ikili (siyah/beyaz) veya az seviyeli çıktıya çevriliyor. Eşik, adım ilerledikçe gerçek ton değerine kayıyor (kuantalama seviyesi 2 → 4 → 256). Renkli (turuncu) bölge kuantalamadan kaçıyor (ya da renk kanalı geç açılıyor). Adım sayısı 36, sabit ~60 ms/adım (36 adım ≈ 2.2 sn).

**Zorluk: orta.** **Uyum: 5.** "Pick at 32×32" için dördüncü varyantın çözülme hissi bu. (Canlı sayfada 2 canvas var, görüntü boyutu 533×400 CSS px.)

**Nasıl uyarlarız.** Kaynak görüntü olarak gerçek 32×32 sprite varyantını kullan. Hücre boyutu 32 piksellik sprite'a **tam bölünen** adımlarda (16 → 8 → 4 → 2 → 1 sprite pikseli = tuvalde 8×8 → ... hücre) inip pikselleşmiş son görüntüye kilitlenir, yani "çözülme" yumuşatma değil net piksellere oturma. Dither renkleri #0B1E28 ve pale #CDD6D1 (iki ton), son aşamada sprite paleti. Imleç yazı makinesi yok: istem sabit mono metin. Sayaç `step 24/36` mono, mint ilerleme çizgisi seçili varyantı gösterir. `image-rendering: pixelated`, tuval tam sayı ölçekte.

---

## 3b. Kokonut Image Generation Card: kaba pikselden keskine, ardından dört varyasyon

Canlı: <https://kokonutui.pro/preview/ai/image-generation-card>.
Ekran görüntüleri: Generate'e basınca kare dizisi (`shots/paid/kokonut-imagegen/g-sheet.png`), bekleme hâli (`shots/paid/kokonut-imagegen/f-sheet.png`).

**Ne yapıyor.** Kart: üstte 4:3 görüntü, altında `1152 × 864 · Seed 97621`, dört küçük varyant küçük resmi, istem metni, model seçici (`Flux 1.1 Pro`), oran (`4:3`) ve `Generate` düğmesi. Beklemede hiçbir şey hareket etmiyor. **Tetik: `Generate` tıklaması.**

Tıklamada: düğme `Generating...` oluyor, görüntü anında **düz renkli iri bloklara** (~12 sütun) düşüyor, sayaç `Step 2/30`. Sonra `Step 8/30`, `14/30`, `21/30`, `27/30` ile bloklar küçülerek keskinleşiyor, görüntünün üstünde ince ilerleme çizgisi doluyor. Aynı anda küçük resimler soluk. Bitince `Step` etiketi meta satırına (`1152 × 864 · Seed ...`) dönüyor ve **dört varyasyon** küçük resmi yeni sonuçla doluyor, ilki seçili çerçeveli. Hareketli kısım ~1.5-1.8 sn. Yeni sonuç farklı renk paleti (adaçayı yeşili) ile geliyor.

**Çıkarılan teknik.** Büyük olasılıkla `<canvas>` ya da CSS ile ölçek küçültüp `image-rendering: pixelated` ile büyütme: "kaba piksel → keskin" aşamaları (yaklaşık 12 → 24 → 48 → 96 → tam çözünürlük sütun). Yani Bayer dither değil, **blok ortalama (mosaic)** adımı. Sayaç ve çizgi JS ile.

**Zorluk: düşük-orta.** **Uyum: 5.** Pick at 32×32'de "4 varyant gelir, birini seç" için neredeyse birebir. Pikselleşme zaten bizim kimliğimiz.

**Nasıl uyarlarız.** Mozaik adımları 32×32 sprite'a hizalı (4×4 → 8×8 → 16×16 → 32×32 hücre). Dört varyant küçük resmi sprite'lar, seçili olan **nane** çerçeve (turuncu yalnızca `Generate`/`Download` düğmesinde). Kart yüzeyi #202021 üstüne #141414 değil: bölüm zeminiyle uyumlu #122D3D. İmleçle yanında gezen önizleme yok: dört varyant ızgarada sabit.

---

## 4a. Kokonut Collection Feature: renk yolu değişince taslak yeniden boyanıyor

Canlı: <https://kokonutui.pro/preview/feature/collection-feature>.
Ekran görüntüsü: renk değişimi kare dizisi (`shots/paid/kokonut-collection/c-sheet.png`).

**Ne yapıyor.** Başlık "Autumn/Winter 26 Collection 04". Üstte filtre sekmeleri (All, Outerwear, Knitwear, Trousers, Accessories), beş karttan oluşan bir hat çizelgesi. Her kart: kod (`AW26-014-CML`), çizgi illüstrasyon (palto, kazak, ceket, pantolon, çanta), ad, fiyat, renk adı, beden ve üç renk noktası. **Bir renk noktasına tıklayınca** illüstrasyonun dolgusu yeni renge geçiyor, kod son eki (`...-CML` → `...-CHR`) ve renk adı (Camel → Charcoal) değişiyor, seçili noktada halka kayıyor.

**Zamanlama.** Dolgu geçişi **200 ms**, `cubic-bezier(0, 0, 0.2, 1)` (ease-out). Ölçüm: SVG `path` elemanlarında `transition: fill 0.2s cubic-bezier(0,0,.2,1), stroke 0.2s ...` hesaplanan stilden okundu. Ara karelerde kahve-gri ara ton görünüyor, yani gerçek renk interpolasyonu. Çizgi/gölge parçaları (`rgb(0 0 0 / 0.14)`) renkten bağımsız kalıyor.

**Çıkarılan teknik.** Satır içi SVG, dolgu `fill` CSS geçişi. Tek bir şablon çizim, dolguyu temadan alıyor. Katmanlar (ana renk, ikincil renk, gölge) ayrı path. Seçim durumu React state.

**Zorluk: düşük.** **Uyum: 4.** "Recolour" özelliğinin gösterimi: aynı sprite, palet değişimi. Piksel sanatta palet takası zaten indeksli renkle yapılır.

**Nasıl uyarlarız.** Sprite'ı SVG değil, **indeksli palet** ile Canvas 2D'de çiz. Renk noktasına tıklayınca palet dizisi 200 ms'de interpole edilerek (GSAP `colorProps`/elle lerp) değişir, sprite şekli aynı kalır. Noktalar tam kare piksel (yuvarlak değil), seçili nokta nane halka. Başlık Mitr.

---

## 4b. Kokonut Kinetic Type Hero: harfler imleçten kaçıyor

Canlı: <https://kokonutui.pro/preview/hero/kinetic-type-hero>.
Ekran görüntüleri: giriş (`shots/paid/kokonut-kinetic/in-sheet.png`), imleç etkisi (`shots/paid/kokonut-kinetic/hover-sheet.png`).

**Ne yapıyor.** Kenardan kenara dev başlık ("Make it unmistakable."). Yüklemede harfler **aşağıdan yukarı** kayarak ve opaklık artarak **soldan sağa dalga** hâlinde yerine oturuyor (ilk kareler boş, ~300-800 ms'de tamam). İmleç başlığın üstüne gelince, imlecin yakınındaki harfler **skewX ile yana eğiliyor** ("kaçıyor") ve uzaklaşınca yumuşakça düzeliyor.

**Çıkarılan teknik.** Her harf iki iç içe `span`: dış (`opacity`/`transform`, giriş animasyonu), iç (`origin-bottom will-change-transform`, `transform: translate3d(0,0,0) skewX(0deg)`, imleç mesafesine göre güncellenen). Başlıkta 45 harf kapsayıcısı. Erişilebilirlik için gerçek metin `sr-only`, görsel kopya `aria-hidden`.

**Zorluk: düşük.** **Uyum: 2.** Eğri/eğilen harf **piksel net duruşa ve "tilted" yasağına** ters, ve imleçle tepki "cursor-side" etkisine yakın. Yine de giriş dalgası (harf harf yükseliş) başlıklar için kullanılabilir.

**Nasıl uyarlarız.** Yalnızca **giriş**: harf harf `y: 100% → 0` (clip maskesi içinde), `stagger: 0.03`, `power3.out`, ~600 ms. İmleç eğmesini alma. Piksel netlik için `transform` değerlerini tam piksele yuvarla (`translate3d` ondalık olmasın).

---

## 5. Aceternity Disintegrating Gallery: piksellerin parçalanması

Canlı: <https://ui.aceternity.com/interactions/disintegrating-gallery> (önizleme girişsiz açık, kod sekmesi kilitli).
Ekran görüntüleri: yükleme (`shots/paid/aceternity/00-load.png`), bekleme kayması (`shots/paid/aceternity/idle-sheet.png`), sürükleme (`shots/paid/aceternity/drag-sheet.png`), sürükleme sonrası (`shots/paid/aceternity/after.png`).

**Ne yapıyor.** Yan yana üç resim şeridi, **tek bir canvas** içinde (774×510, çözünürlük 1×). Şerit kendiliğinden yavaşça kayıyor (~40-60 px/sn). Ekranın **kenarlarına** yaklaşan bölüm **kare karelere** ayrışıyor: kenara yakın kareler küçük, dağınık, kısmi saydam ve yatay yönde sürüklenerek uçuyor, ortada resim bütün. Tersi kenardan geri girerken kareler toplanıp birleşiyor. Sürükleyince (fare basılı + yatay hareket) kayma hızlanıyor, parçalanma daha agresif, bırakınca ~0.8 sn'de yavaşlayıp otomatik kaymaya dönüyor. Kareler birkaç boyutta (≈ 6-16 px), bazı kareler rengi çevresinden ayrı (parıltılı) ve bir kısmı kesinlikle saydam.

**Çıkarılan teknik.** Sayfa "WebGL" diyor. Resim bir dokuda, her karo için pozisyona bağlı bir eşik değeri (kenara uzaklık × gürültü) var. Eşiği aşan karo çizilmiyor ya da kaydırılarak/küçültülerek/solarak çiziliyor. Canvas 2D'de aynısı: ızgara hücreleri üzerinde `drawImage(src, sx,sy,s,s, dx,dy,s,s)` ve hücre başına sabit rastgele sayı (gürültü).

**Zorluk: orta** (Canvas 2D ile, WebGL'siz). Karo sayısı birkaç bin, `drawImage` 60 fps'e yeter.
**Uyum: 4.** "Alpha cleanup: kaldırılan pikseller düşüyor" için kavramsal olarak aynı: hücre hücre kopma. Bizde yatay değil **aşağı düşme**.

**Nasıl uyarlarız.** Sprite'ın alpha ile silinen arka plan pikselleri (checkerboard veya düz renk arka plan) **ızgara hücresi olarak sprite piksel boyutunda** kopar, yerçekimiyle 300-500 ms düşer (`y += v; v += g`), düşerken alpha 1 → 0, hücre tam piksel boyutunda (yuvarlak/yumuşak değil) kalır. Kopma sırası rastgele değil, **üstten alta tarama** (temizleme aracı hissi). Renkler #CDD6D1 üstünde #163D57 arka plan pikselleri. Kenar şerit/galeri yok: tek sprite. Tetik: bölüm görünür olunca bir kez, sonra `Replay`.

---

## 6. ReactBits Pro Stipple Type: noktalarla yazı

Sayfa: <https://pro.reactbits.dev/docs/components/stipple-type>. Önizleme `iframe` içinde tek canvas (1094×520). Giriş gerekmedi.
Ekran görüntüleri: bekleme (`shots/paid/stipple/00-load.png`), dinlenme hâli (`shots/paid/stipple/rest.png`), sürükleme (`shots/paid/stipple/stir-sheet.png`), yakın plan (`shots/paid/stipple/stir-zoom.png`), sürükleme sonrası (`shots/paid/stipple/settle.png`).

**Ne yapıyor.** Sayfanın kendi açıklaması: "A marbled-ink headline that swirls and breaks into stipple as you stir it". Karanlık zeminde "Made by hand" harfleri **mermer mürekkep** dokusuyla dolu (beyaz zemin, siyah akışkan damarlar). İmleç/sürükleme harf içindeki dokuyu **karıştırıyor** (damarlar çevriliyor). Karıştırılan yerlerde doku dağılıp **noktalı (stipple) benek** görünümüne geçiyor. Bırakınca ~birkaç sn'de yeniden sakinleşiyor.

**Dürüst not.** Bu bileşen "yazının noktalarla çizilmesi" **değil**: dinlenme hâlinde dolu mermer dokulu harf, noktalar yalnızca karıştırma sırasında ve yerel olarak görülüyor. Headless ortamda (yazılımsal GL) sürükleme tepkisi zayıf kaldı, stipple geçişini tam ölçemedim (yalnızca yakın planda 'e' harfi çevresinde benek gördüm). Süre/eğri bilgisi yok.

**Çıkarılan teknik.** Canvas (muhtemelen WebGL/shader): harf maskesi + akışkan benzeri yer değiştirme alanı (advection) + yoğunluğa göre noktalama. Kesin değil.

**Zorluk: yüksek** (akışkan). Ama bizim ihtiyacımız basit: dinlenme hâlinde sabit nokta-matris wordmark, **bunu** akışkansız yapabiliriz → orta-düşük.
**Uyum: 2** (gösterilen bileşen olarak). Stipple fikri (nokta ile yazı) için ilham olarak 3.

**Nasıl uyarlarız.** "GameArtCraft" wordmark'ını Canvas 2D'de bir ofscreen'e çiz, `getImageData` ile maskeyi oku, 6-8 px'lik **kare** piksel noktaları (yuvarlak değil) yerleştir. Yükleme/görünüre girişte noktalar rastgele sırayla belirsin (`stagger` ile her biri 0 → 1 ölçek, toplam ~900 ms). Hover'da imleci kaçırma yok. Renk pale #CDD6D1, zemin #0B1E28, birkaç nokta nane (parıltı). Not: bu bileşen için erişilebilir `aria-label` ve gerçek metin gerekli.

---

## 7. ReactBits Pro 8-bit şablonu: piksel düğmeler ve piksel alev CTA

Sayfa: <https://rbp-8-bit-template.vercel.app/> (Next.js, Geist + Geist Mono, giriş yok).
Ekran görüntüleri: yükleme (`shots/paid/8bit/00-load.png`), hero piksel bloklar (`shots/paid/8bit/hero-sheet.png`), alevli CTA (`shots/paid/8bit/cta-sheet.png`).

**Ne yapıyor.**
- **Piksel düğmeler.** Düğme köşeleri yuvarlak değil, **basamaklı (çentikli) 1-2 pikselli kesik**: `Start for free` siyah dolgu, `Watch the demo` ve `Book a demo` beyaz dolgu + açık gri çentikli kenar. Yazı normal sans. Hover davranışı sayfada ek bir şey göstermedi (ince).
- **Hero sağ üstte piksel blok bulutu**: ~36 px kare hücreler, her hücre kendi opaklığıyla ~0.4-0.6 sn'lik döngüde yanıp sönüyor, renk kahve-turuncu → açık şeftali arasında kayıyor, sol-alta doğru seyrelip kayboluyor. (canvas 508×456 @ ~1.2×)
- **Alevli CTA (sayfa sonu).** Tam genişlikte tuval (1214×601): altta **piksel alev**: kare hücreli kıvılcım/alev profili aşağıdan yukarı yükseliyor, sarı → açık turuncu → pembe gradyan, uç noktalarda tek tek hücreler kopup yukarı uçuyor (kıvılcım). Metinler ("Make your next video in minutes", `Start for free`, `Book a demo`) üstte. Hücre boyutu ~12-16 px.

**Zamanlama.** Alev sürekli döngü, ~8-12 fps "kare kare" hissi (kare düşük, akıcı değil), kaydırma ile CTA görünür olunca başlıyor (ya da hep çalışıp görünür olunca kareleniyor). Tam kare hızı ölçülemedi.

**Çıkarılan teknik.** Canvas 2D hücresel alev: her sütunda ısı değeri (Doom-fire algoritması benzeri), her karede aşağıdan yukarı yayılıp rastgele sönümleniyor, hücre rengi ısıya göre rampa. Kıvılcım: rastgele hücreler yukarı kayıp sönüyor. Hero bulutu: hücre başına rastgele fazlı opaklık/renk osilasyonu.

**Zorluk: orta.** Doom-fire ~60 satır, ama güzel görünmesi palet ve sönümleme ayarı ister.
**Uyum: 5.** "Download CTA" için alev doğrudan oyun/piksel dilinde. Çentikli düğmeler de bizim kimliğe yakın.

**Nasıl uyarlarız.**
- Alev paleti **turuncu = eylem**: yalnızca **CTA düğmesinin hemen arkasında/altında** küçük bir alev, geri kalan bölümde yok. Alev rampa: #7A2E00 → #E8610A → #F6A04D → #FFE2B0 (kıvılcım). Zemin #0B1E28. Sayfanın geneline taşmaz.
- Hücre 8 px, tuval `image-rendering: pixelated`, 12 fps sabit (`setInterval` / GSAP `ticker.fps(12)`) piksel sanatı kare hızı hissi için.
- Düğme: çentikli köşe CSS ile (`clip-path: polygon(...)` veya `box-shadow` basamakları), turuncu dolgu + #141414 yazı (Mitr). Hover: 1 piksel aşağı basma (`translateY(2px)`), anlık, easing yok.
- `prefers-reduced-motion`: sabit tek kare alev.

---

## 8. ReactBits Pro Imageworks: tek render, varyant ızgarasına çoğalıyor

Sayfa: <https://rbp-imageworks-template.vercel.app/> (Lenis ile yumuşak kaydırma, Geist + Instrument Serif, GSAP/ScrollTrigger tespit edilmedi).
Ekran görüntüleri: yükleme (`shots/paid/imageworks/00-load.png`), giriş + tek görüntü büyümesi (`shots/paid/imageworks/q-sheet.png`), çoğalma + seçme (`shots/paid/imageworks/m-sheet.png`).

**Ne yapıyor.** Tamamen **kaydırmayla sürülen** (scrub) tek bir sabitlenmiş sahne (yaklaşık 2000-3000 px kaydırma boyunca):
1. İstem metni ("Launch hero. One glass form, lit soft, floating...") kelime kelime **koyulaşıyor** (gri → siyah), kaydırdıkça.
2. Altında küçük bir görüntü belirip büyüyerek ekranı dolduruyor, altta "First take. Thirty-one seconds." etiketi.
3. Görüntü küçülüp tek kart oluyor, "Ask for twelve, not one." Tek kart **12 karta çoğalıp** hafif döşenmiş bir dağınık kümeden (`~scroll 4300`) düzgün 4×3 ızgaraya **yayılıyor** (~600 px kaydırma). Her kartta farklı renk tonu (As briefed, Cooler, Softer, Darker, Muted, Warmer, Punchier, Faded, Mono, Brighter, Flatter, Deeper). Çoğalma kaydırmaya bağlı, geri kaydırınca geri toplanıyor.
4. ~900 px tutma, sonra bir kart ("Warmer") öne çıkıp ekranı dolduruyor, diğerleri soluyor: "Keep the one you'd pitch." `Kept: warmer, as the board suggested.`

**Çıkarılan teknik.** `position: sticky` sahne + kaydırma ilerlemesine bağlı transform/opacity interpolasyonu (burada Lenis + muhtemelen Motion'ın `useScroll`; bizde GSAP ScrollTrigger `scrub: true` ile eşdeğer). Çoğalma: 12 kartın başlangıç `x/y/rotate` (kümelenmiş) → son `x/y` (ızgara) tween'i, `stagger` ile hafif gecikmeli.

**Zorluk: orta.** **Uyum: 3.** "Generate again" geçmişi için çoğalan varyant fikri uygun ama kaydırma-sabitleme uzun ve landing akışını ağırlaştırır, ayrıca kartlar dağınık/eğik yığın olarak başlıyor (bizde eğik kart yasak).

**Nasıl uyarlarız.** Dağınık-eğik küme yerine tek sprite **kendi konumundan** 3×4 ızgaraya kayarak çoğalır (dönüş yok, `x/y` tween, piksel tam sayıya yuvarlanmış). ScrollTrigger `scrub: 0.5`, sabitleme yok ya da kısa (`end: "+=60%"`). Etiketler Atkinson Mono (`Warmer`, `Cooler` yerine "Seed 4821"). Seçilen kart nane çerçeve.

---

## 9. ReactBits Pro Softfocus: pikselli/bulanıktan keskine adımlar

Sayfa: <https://rbp-softfocus-template.vercel.app/> (Lenis, tek canvas hero'da).
Ekran görüntüleri: genel akış (`shots/paid/softfocus/q-sheet.png`), "From soft to sharp" adımları (`shots/paid/softfocus/p-sheet.png`), Describe adımı yakın plan (`shots/paid/softfocus/zoom-describe.png`).

**Ne yapıyor.** "From soft to sharp in three moves" bölümü: solda üç madde (Describe, Direct, Resolve), sağda büyük bir görüntü. Kaydırdıkça etkin madde **gri kutuya** alınıp açılıyor (açıklaması görünüyor), görüntü her adımda keskinleşiyor:
- *Describe*: görüntü **ağır bulanık** ve üstünde ~8 px aralıklı **nokta ızgarası** (yarı saydam beyaz noktalar). Alt etiket: "Layered mountains at blue hour..." `1 of 3`.
- *Direct*: nokta ızgarası ve bulanıklık azalıyor, sol üstte **üç kaydırıcılı panel** (Light, Motion, Depth) beliriyor.
- *Resolve*: tam keskin, sağ üstte `Ready in 4K` rozeti, `3 of 3`.
Bölüm ~1500 px kaydırmaya yayılmış, adım geçişi kaydırmaya bağlı (sabitlenmiş).

**Dürüst not.** "Pikselleşmiş" dediğim şey gerçek mozaik değil: görüntü bulanık ve üstünde nokta deseni maskesi (CSS radyal gradyan ya da canvas noktalama). Gerçek piksel mozaiği yok.

**Zorluk: orta.** **Uyum: 3.** HD paneli için "üç adım, her adımda daha net" iyi bir anlatı, ama bulanıklık yerine bizim için gerçek piksel mozaik daha dürüst (HD = çözünürlük artışı).

**Nasıl uyarlarız.** Bulanıklık yok. Adımlar: 32×32 → 64×64 → 128×128 sprite büyütme, her adım `image-rendering: pixelated` ile **keskin** kareler (daha çok piksel = daha çok ayrıntı). Üç madde Mitr, sol listede seçili madde nane işaret. Kaydırıcı paneli yok (sahte UI): yalnızca iki satır mono metin (`Upscale 4×`, `Palette locked`).

---

## 10. NyxUI footer blokları: dev ana hatlı wordmark

Sayfa: <https://nyxui.com/blocks/category/footer>. Altı footer bloğu önizlemede açık, **yalnızca Footer 05 dev wordmark içeriyor**; Pro'ya özel görünen ek footer yok (sayfada başka `svg text` yok). Kod sekmesi kilitli ($129 Pro).
Ekran görüntüleri: Footer 05 (`shots/paid/nyx/footer05.png`), sayfa yüklemesi (`shots/paid/nyx/00-load.png`).

**Ne yapıyor.** Koyu footer, üstte bağlantı satırı (Docs, Components, ...), telif, tema düğmesi. En altta dev **"NYX UI"** SVG `<text>`: **dolgu yok (`fill: none`)**, 1 px **kesikli** (`stroke-dasharray: 5px 5px`) çizgi, `oklab(0.985 0 0 / 0.15)` (yüzde 15 opak beyaz). `viewBox="0 0 800 120"` içinde 200 px font, bu yüzden harflerin **alt yarısı kırpılıyor** (yaklaşık yarı yükseklik görünür). Font Satoshi. Statik: hesaplanan `animation: none`. Önizlemeler arası kare farkı hover/tema kaynaklı.

**Çıkarılan teknik.** SVG `text` + `stroke-dasharray`, taşan kısım `overflow: hidden`. Kesikli çizgi hareket etmiyor (animasyon yok).

**Zorluk: düşük.** **Uyum: 3.** Dev ana hat wordmark footer için doğru dil ama bizim "pixel crispness" için SVG text değil **piksel font/ızgara** gerekir. İlham: alta kırpılmış yarım yükseklik ve %15 opaklık.

**Nasıl uyarlarız.** Wordmark'ı SVG yerine Canvas 2D / CSS ile **piksel ızgarasında** çiz (her harf 5×7 piksel matris, hücre 12 px). Dolgu yok, 1 hücre kalınlığında **kesikli** kenar (nokta nokta). Renk pale #CDD6D1 @ %20 üzerinde #0B1E28, alt %40'ı `overflow: hidden` ile kırpılır. Görünür olunca kenar pikselleri sırayla yanar (GSAP stagger ~700 ms), sonra statik. İsteğe bağlı: Kokonut `wordmark-footer` (ekran görüntüsü (`shots/paid/kokonut-wordmark-footer/shot.png`), <https://kokonutui.pro/preview/footer/wordmark-footer>) tam dolgu sans-serif, alttan kırpılmış, ince tek renk. Bu da bir alternatif referans.

---

## 11. Skiper 76: özellik indeksi

Sayfa: <https://skiper-ui.com/v1/skiper76> ("Apple Feature Block"). Önizleme tam sayfa açık, kod kilitli.
Ekran görüntüleri: yükleme (`shots/paid/skiper76/00-load.png`), tıklama kareleri (`shots/paid/skiper76/c-sheet.png`), kaydırma denemesi (`shots/paid/skiper76/w-sheet.png`).

**Ne yapıyor.** Siyah zeminde ortada telefon görseli, solda yedi **hap şeklinde** madde (Colors, Aluminum Unibody, Vapor Chamber, Ceramic Shield, Immersive Pro Display, Camera Control, Action Button) `+` ikonlu. Bir hapa tıklayınca: hap **yuvarlak köşeli kutuya genişleyip** açıklama metni (kalın başlık + paragraf) gösteriyor (~300 ms, yükseklik otomatik, metin fade-in), **alttaki hapların hepsi aşağı kayıyor**, ve sağdaki görsel **farklı bir parçaya (patlatılmış iç görünüm)** geçiyor (çapraz solma ~300-400 ms). Önceki açık hap kapanıyor (tek seferde yalnız biri açık, akordeon).

**Dürüst not.** İsminde "feature scroll" geçiyor ama masaüstünde **kaydırmaya tepki ölçülmedi** (kaydırma denemesinde hiçbir şey değişmedi). Davranış tıklama kaynaklı. Mobilde iç kaydırma kapsayıcısı var (3523 px), onu doğrulamadım.

**Çıkarılan teknik.** Akordeon (açık öğe state'i), yükseklik animasyonu, görsel `AnimatePresence` benzeri çapraz geçiş. Görseller ayrı JPG'ler.

**Zorluk: düşük.** **Uyum: 3.** Feature index için iyi, ancak tam sayfa ürün fotoğrafı bizde sprite/tuval olur. Hap şekli yuvarlak: bizde keskin köşe ya da çentikli piksel köşe.

**Nasıl uyarlarız.** Hap yerine düz dikdörtgen satır (1 px #163D57 kenar), seçili satır nane sol çubuk (4 px). Açılma 200 ms `power2.out` (yükseklik), görsel geçişi **çapraz solma değil** anlık piksel dizilimi (sprite değişimi). Sağ görsel feature'a göre canvas sprite sahnesi. Klavye: `Arrow Up/Down` + `Enter`, `aria-expanded`.

---

## 12. Tailark Quartz expandable-features

Sayfa: <https://tailark.com/blocks/quartz/expandable-features> (iki varyant, `iframe`: [view/expandable-features-1](https://tailark.com/view/expandable-features-1?theme=dark), [view/expandable-features-2](https://tailark.com/view/expandable-features-2?theme=dark)). Giriş gerekmedi.
Ekran görüntüleri: varyant 2 yükleme (`shots/paid/tailark-v2/00-load.png`), varyant 2 kare dizisi (`shots/paid/tailark-v2/f-sheet.png`), sayfa yüklemesi (`shots/paid/tailark/00-load.png`).

**Ne yapıyor (varyant 2).** Başlık "Powerful features for modern teams". Altında yan yana iki görsel kart (sol geniş ~2/3, sağ dar ~1/3), her birinin altında ince çizgi, özellik adı ve açıklama. **Otomatik ilerliyor**: etkin kartın altındaki ince çizgi soldan sağa **doluyor** (ilerleme çubuğu, ~6-7 sn), dolunca etkin kart **daralıyor, diğeri genişliyor** (flex-grow takası ~0.5-0.8 sn), açıklama metni etkin olanda parlak, pasifte soluk. Sonra diğerinin çizgisi dolmaya başlıyor ve döngü sürüyor. Varyant 1 aynı mantık, açıklamalar daha uzun metin.

**Çıkarılan teknik.** Flex düzende `flex-grow` geçişi (genişlik takası), her kartta ilerleme çizgisi `scaleX(0 → 1)` CSS/JS zamanlayıcı, bitince index++. İçerik (harita noktaları, model seçici) iç kırpma ile kartın boyutuna uyum sağlıyor, harita çerçevesi genişleyince daha çok görünüyor.
Tıklamayla manuel geçiş **denenmedi**.

**Zorluk: düşük.** **Uyum: 4.** Feature index için temiz: otomatik tur + ilerleme çizgisi, yer kaplamıyor.

**Nasıl uyarlarız.** İlerleme çizgisi mint (seçili durum) 2 px, tam piksel adımlı (`steps(24)` ile dolum, düz değil) → piksel kimlik. Takas süresi 350 ms `power2.inOut`, görseller sprite sahneleri. Fare üstüne gelince/odaklanınca otomatik tur duraklar, tıklama etkin öğeyi seçer (`aria-selected`). Dört öğe: Generate, Cleanup, Recolour, Export.

---

## Önce yeniden yapılacaklar (ilk 6, sıralı)

| Sıra | Bileşen | Hedef | Neden önce | Zorluk |
|---|---|---|---|---|
| 1 | [Kokonut Image Generation Card + Dither Reveal](#3b-kokonut-image-generation-card-kaba-pikselden-keskine-ardından-dört-varyasyon) (3a/3b) | Pick at 32×32 | Ürünün çekirdek anı (4 varyant, seç). Kimliğimizle birebir örtüşüyor, mozaik/dither adımları ucuz. | düşük-orta |
| 2 | [Fleet cümle → paralel şeritler](#1-fleet-şablonu-cümle-paralel-şeritlere-dağılıyor) | Background jobs | Anlatılan özelliğin kendisi. Tek GSAP timeline, canvas gerektirmez. (Agent Flow'daki nabız/fan-out fikri buraya katılır.) | orta |
| 3 | [8-bit piksel alev CTA + çentikli düğme](#7-reactbits-pro-8-bit-şablonu-piksel-düğmeler-ve-piksel-alev-cta) | Download CTA | Dönüşüm düğmesi, turuncu eylem kuralıyla uyumlu, Doom-fire ucuz. | orta |
| 4 | [Aceternity parçalanma, düşen pikseller](#5-aceternity-disintegrating-gallery-piksellerin-parçalanması) | Alpha cleanup | Alpha temizleme özelliğini tek bakışta anlatıyor, Canvas 2D yeter. | orta |
| 5 | [Kokonut Collection renk geçişi](#4a-kokonut-collection-feature-renk-yolu-değişince-taslak-yeniden-boyanıyor) | Recolour | En ucuz ve en net: palet takası 200 ms, indeksli renk ile doğal. | düşük |
| 6 | [Tailark expandable-features](#12-tailark-quartz-expandable-features) | Feature index | Düşük maliyetli, kendiliğinden dönen ilerleme çizgili özellik turu. | düşük |

Sıra dışı notlar: Imageworks çoğalma ızgarası (#8) "Generate again" geçmişi için 7. aday. Kokonut Kinetic Type (#4b) ve Stipple Type (#6) yasaklarımıza (eğik harf, imleç tepkisi, akışkan doku) en çok sürtünen ikisi, yalnızca giriş dalgası ve nokta-matris fikri alınır.

## İncelenemeyen / sınırlı kalan noktalar

- **Kokonut Pro tanıtım sayfaları** (`kokonutui.com/docs/pro`, `.../backgrounds/dither-reveal-hero`, `.../ai/image-generation-card`): yalnızca statik WebP, hareket yok. Hareket `kokonutui.pro` canlı demolarından ölçüldü.
- **Stipple Type**: sürükleme tepkisi başsız yazılım GL'de zayıftı, stipple/benek geçişinin süre ve eğrisi ölçülemedi.
- **8-bit alev**: kesin kare hızı ve hücre boyutu ölçülemedi (tahmin).
- **Skiper 76**: masaüstünde kaydırma etkisi bulunamadı, mobil iç kaydırma doğrulanmadı.
- **Tailark**: tıklamayla manuel geçiş ve hover duraklatma denenmedi.
- **NyxUI**: kod sekmesi ve Pro'ya özel ek footer bloğu görünmüyor/kilitli.
- **Tüm süreler** ekran görüntüsü döngüsü kaynaklı ±150 ms belirsizlik taşır, `~` işaretlidir.
