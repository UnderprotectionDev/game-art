# GameArtCraft landing: bileşen seçkisi (görsel inceleme sonucu)

Kapsam: sahibin Design.txt listesindeki 35 site ve GSAP demoları (demos.gsap.com). Yöntem: her öğe tarayıcıda (Playwright/Chromium) açıldı, ekran görüntüsü alındı, hover/scroll/sürükle gerektirenler ikinci kareyle denendi; ücretli/Pro öğelerin önizlemeleri de incelendi. Kod kapalı olanlar (OriginKit, Pro bloklar) yalnız görünüşe göre değerlendirildi ve kendimiz yeniden yazacağız.
Gösterim: her bileşen adı tıklanabilir bir bağlantıdır; bölüm tablolarında Ücretsiz bileşenler önce, Ücretli olanlar sonra gelir; "?" = ücret bilinmiyor.
Ücret açıklaması: Ücretsiz = açık/kopyalanabilir; Ücretli = Pro (önizleme görülebilir, kod kapalı); ? = lisans/ücret doğrulanmadı.

## Kapsam boşlukları

| Site | Sorun |
|---|---|
| scrollxui.dev | HTTP 402 (`DEPLOYMENT_DISABLED`): hiçbir şey görülemedi. |
| aliimam.in | Park edilmiş alan; yalnız Wayback adlarına ve 21st.dev profiline dayanıyor (görülmedi). |
| Animata | `halftone-image` ve `shattered-glass` yalnız durağan kareden ya da addan değerlendirildi. |
| UICapsule | Ağır WebGL öğeleri (orb, desktop-os) yalnız durağan kareden ya da addan değerlendirildi. |
| OriginKit | `/functional` içinde zaman aşımına uğrayan 15 widget görülemedi. |
| GSAP demoları | Scroll'a bağlı demolar yalnız scroll 0 + sürükleme ile denendi. |
| ReactBits Pro | Zaman aşımına uğrayan 8 bileşen görülemedi. |
| "Diğer kütüphaneler" turu | Kaynak-okuma seçimleri; görsel doğrulama yok. |

## Öne çıkanlar (ilk 25)

Sıra önem sırasıdır (sıralama ücrete göre değiştirilmedi).

| # | Bileşen | Kütüphane | Ücret | Ne yapıyor | GameArtCraft'ta nerede |
|---|---|---|---|---|---|
| 1 | [Fleet şablonu](https://fleet-template-omega.vercel.app/) | KokonutUI Pro | Ücretli ($59) | tek cümle 4 paralel agent şeridine açılır | Paralel agent işleri (4 aday, recolour, cleanup, export şeritleri; her şerit bir sprite doldurur) |
| 2 | [8-bit şablonu](https://rbp-8-bit-template.vercel.app/) | ReactBits Pro | Ücretli ($49 veya Ultimate) | pikselden dağılan mozaik hero, pikselli köşeli butonlar, piksel alanı, 8-bit WebGL alev CTA'sı | Hero + Download CTA + footer (en doğrudan referans) |
| 3 | [pixel-transition](https://reactbits.dev/animations/pixel-transition) | ReactBits | Ücretsiz | (sahip beğendi) kart kare piksellerle dağılır, içerik değişir, geri belirir | Prompt ↔ sonuç, önce/sonra, bölümler arası geçiş (piksel boyutu sanat gridine eşit) |
| 4 | [pixel-blast](https://reactbits.dev/backgrounds/pixel-blast) | ReactBits | Ücretsiz | dithered piksel bulutları, imleçle yanar | Hero/CTA arka planı, teal-lacivert |
| 5 | [light-rays](https://reactbits.dev/backgrounds/light-rays) | ReactBits | Ücretsiz | (sahip beğendi) üst kenardan inen hacimsel ışık huzmeleri | Hero arka planı; solgun #CDD6D1/teal, uygulama penceresine gece-göl sisi gibi düşer |
| 6 | [dither-veil](https://reactbits.dev/animations/dither-veil) | ReactBits | Ücretsiz | 1-bit dither fotoğraf imleçle tam renge "yanar" | Hero şövalye portresi; dither'dan renge (aday → seç, recolour) |
| 7 | [shuffle](https://reactbits.dev/text-animations/shuffle) | ReactBits | Ücretsiz | piksel font gibi görünen başlık harfleri karışıp yerine oturur | Hero H1 girişi |
| 8 | [Sub-agent Fanout](https://interfaces.show/sub-agent-fanout/) | Interfaces.show | Ücretsiz | görev düğümü 4 uzman agent'a dağılır, satırlar Working → done, sonra birleşir | Paralel işler: Generate / Recolour / Cleanup / Export, sonuç karosu sprite |
| 9 | [Diffusion Denoiser](https://interfaces.show/diffusion-denoiser/) | Interfaces.show | Ücretsiz | 12x12 kaba blok ızgara adım adım şekle dönüşür | "Prompt → görsel" piksel demosu (gerçek sprite ile, gece-göl paleti) |
| 10 | [generative-grid](https://paceui.com/components/crafts/generative-grid) | PaceUI | Ücretsiz | görsel quadtree alt bölmesiyle bulanıktan netliğe çözülür | 4 adayın kaba bloklardan sprite'a çözülerek gelmesi |
| 11 | [dither-image](https://www.cult-ui.com/docs/components/dither-image) | Cult UI (MIT) | Ücretsiz | Bayer dither çerçeve, kısmi maskelerle temiz→dither geçişi | Önce/sonra paneli, alfa temizliği/piksel kartı, hero sanat plakası |
| 12 | [pixel-art-night](https://www.originkit.dev/components/pixel-art-night) | OriginKit | Ücretli | suyun üstünde dithered piksel tutulma, dalga + hover, piksel boyutu kaydırıcılı | Gece-göl hero arka planı (paletle neredeyse 1:1), kaydırıcı = true-size |
| 13 | [disintegrating-gallery](https://ui.aceternity.com/interactions/disintegrating-gallery) | Aceternity | Ücretli | görseller kare piksellere dağılır, scroll ile birleşir (WebGL) | Sprite ↔ HD illüstrasyon geçişi, galeri |
| 14 | [morphing-hero-section](https://ui.aceternity.com/blocks/hero-sections/morphing-hero-section) | Aceternity | Ücretli | "Download for Mac" hero, uygulama penceresi sahneler arasında morf eder | Hero: pencere prompt → 4 aday → düzenle → export arasında dönüşür |
| 15 | [imageworks şablonu](https://rbp-imageworks-template.vercel.app/) | ReactBits Pro | Ücretli | "Ask for twelve, not one": tek render 4x3 varyant ızgarasına çoğalır, seçilen yakınlaşır | Prompt → 4 aday → seç scroll hikâyesi |
| 16 | [softfocus şablonu](https://rbp-softfocus-template.vercel.app/) | ReactBits Pro | Ücretli | sabitlenmiş 3 adım; görsel pikselli/bulanıktan netleşir | Piksel sanat → HD illüstrasyon ilerleyen netleşme |
| 17 | [Dithered charts + avatar + button](https://tripwire.sh/dither-kit) | dither-kit | Ücretsiz | dither dolgulu grafikler, isimden üretilen piksel avatar, hover'da yoğunlaşan dither buton (lisans doğrulanmadı) | Paralel iş paneli, iş başına avatar, CTA hover'ı |
| 18 | [Matrix](https://ui.elevenlabs.io/docs/components/matrix) + [Pong bloğu](https://ui.elevenlabs.io/view/pong-01) | ElevenLabs UI (MIT) | Ücretsiz | yuvarlak nokta matris ekran (rakam/yükleyici/yılan presetleri), oynanabilir pong | Durum LED'i/ticker, hero oyuncağı, 32x32 sprite'ı nokta matrisle gösterme |
| 19 | [voxel-landing](https://www.uicapsule.com/ui/voxel-landing) | UICapsule | ? | karanlık izometrik voxel şehir, voxel yazı, minik figürler | Hero ya da hikâye sahnesi (piksel blok, gece-göl renkleri) |
| 20 | [pixel-heading-character / pixel-heading-word](https://www.cult-ui.com/docs/components/pixel-heading-character) | Cult UI (MIT) | Ücretsiz | harfler hover/dalga ile piksel fontlar arasında döner | Kinetik başlık; piksel ızgaradan temiz yazıya morf = prompt → sanat |
| 21 | [chroma-grid](https://reactbits.dev/components/chroma-grid) | ReactBits | Ücretsiz | gri tonlu kart ızgarası, imleç spot ışığı rengi geri getirir | Sprite galerisi / recolour tadımlığı |
| 22 | [dot-builder](https://paceui.com/components/dot-builder) | PaceUI | Ücretsiz | 9x9 LED nokta kare düzenleyici, kare şeridi, dışa aktarma | Sayfada "kendin dene" piksel düzenleyici ya da uygulama düzenleme + kare şeridi referansı |
| 23 | [Agenta şablonu](https://template-agenta.vercel.app/) | KokonutUI Pro | Ücretli ($59) | dithered piksel mozaik portre hero, 1-bit stipple karolar | Hero görseli ve özellik kartları (dither dili) |
| 24 | [draggable-grid](https://www.originkit.dev/components/draggable-grid?preset=base) | OriginKit | ? | Sürüklenip fırlatılan sonsuz ızgara | Asset kütüphanesi: üretilen 5–10 asset'te gezinme (kullanıcı seçimi) |
| 25 | [Sticky Footer](https://www.fancycomponents.dev/docs/components/blocks/sticky-footer) | fancycomponents | Ücretsiz | (kullanıcı seçimi) scroll sonunda açılan sabit footer | Download CTA + footer |

Ek güçlü adaylar (ilk 25'e sığmadı):

| # | Bileşen | Kütüphane | Ücret | Ne yapıyor | GameArtCraft'ta nerede |
|---|---|---|---|---|---|
| 1 | [Image Generation Card](https://kokonutui.com/docs/ai/image-generation-card) | KokonutUI | Ücretli | Kaba bloklardan netliğe, sonra 4 varyasyon | Üretim anı |
| 2 | [agent-relay](https://reactbits.dev/micro/agent-relay) | ReactBits | Ücretsiz | Router → uzman agent'lar | Paralel agent işleri |
| 3 | [refine-frame](https://reactbits.dev/micro/refine-frame) | ReactBits | Ücretsiz | Görsel aşamalardan geçer, yerleşim kaymaz | Üretim anı |
| 4 | [AI Agent Lanes](https://kokonutui.com/docs/ai/ai-agent-lanes) | KokonutUI | Ücretsiz | Dithered çubuklu Gantt | Paralel agent işleri |
| 5 | [Pixel Image](https://magicui.design/docs/components/pixel-image) | Magic UI | Ücretsiz | Görseli piksel piksel gösterir | Sprite → HD |

## İçindekiler

| # | Bölüm | Kaç bileşen | Kısa açıklama |
|---|---|---|---|
| 1 | [Hero ve arka plan](01-hero-ve-arka-plan.md) | 30 | Piksel, dither ve gece atmosferi arka planları; hero kompozisyonları. |
| 2 | [Başlık ve kinetik yazı](02-baslik-ve-yazi.md) | 30 | Piksel font, parçacık, ASCII ve kinetik başlık efektleri. |
| 3 | [Prompt girişi ve 4 aday → seç](03-prompt-ve-aday-secimi.md) | 30 | Prompt kutusu, üretim anı, 4 adayı seçtirme. |
| 4 | [Kelimelerle düzenleme, recolour, önce/sonra](04-duzenleme-recolour-once-sonra.md) | 17 | Önce/sonra kaydırıcıları, recolour ve kelime kelime düzenleme. |
| 5 | [Alfa temizliği ve piksel çözülme](05-alfa-temizligi.md) | 14 | Tarama, dağılma, piksel çözülme ve dither geçişleri. |
| 6 | [1:1 gerçek boyut ve HD](06-gercek-boyut-ve-hd.md) | 17 | Büyüteç, ölçü imleci, 32x32 ızgara, sprite → HD. |
| 7 | [Paralel agent işleri ve akış](07-agent-isleri.md) | 30 | Paralel iş şeritleri, hub, board ve durum göstergeleri. |
| 8 | [Asset kütüphanesi, galeri, sürüklenebilir alan](08-asset-galeri.md) | 30 | Sonsuz tuval, galeri ızgaraları, paket ve kadro metaforları. |
| 9 | [Özellik listesi ve scroll hikâyesi](09-ozellik-listesi-ve-scroll.md) | 30 | Hover önizlemeli liste, bento, sabitlenmiş scroll adımları. |
| 10 | [Download, CTA ve footer](10-download-cta-footer.md) | 30 | İndirme blokları, butonlar, CTA ve footer kompozisyonları. |
| 11 | [Küçük etkileşimler ve sürprizler](11-kucuk-etkilesimler.md) | 30 | İmleç oyuncakları, parçacıklar, dock, mikro polish. |
| 12 | [Awwwards, rakipler ve önceki araştırmalar](12-awwwards-ve-ilham.md) | 8 tablo | Awwwards, rakipler ve önceki araştırmalar. |
| 13 | [Önerilen bileşenler ve sayfa planı](13-onerilen.md) | 10 bölüm | **Benim önerim:** bölüm bölüm ana bileşen + yedek. |
| 14 | [Ücretli olup benzerini yapacaklarımız, lisans özeti, elenenler](14-ucretli-lisans-elenenler.md) | 3 tablo | Ücretli kalemler, lisanslar ve elenenler. |
| 15 | [GSAP demoları (derin inceleme)](15-gsap-demolari.md) | ≤30 | Resmi GSAP demolarından en iyi 30, çalışır halde incelendi. |
| 16 | [Kesin seçim (v4)](16-secim.md) | 15 bölüm | **Kullanılacaklar:** Astra + Opus incelemeleri ve PRD ile doğrulanmış set, 3 imza anı, gereken asset'ler. |
| 17 | [Landing tasarım planı](17-tasarim-plani.md) | 2 aşama | **Plan:** Aşama 1 bileşenler (ücretli bileşen referansları, içerikten bağımsız kurulum, `/lab`), Aşama 2 landing sayfası (kararlar o aşamada kullanıcıyla). |
