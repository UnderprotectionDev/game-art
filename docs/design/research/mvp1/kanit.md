# Kanıt defteri

[Karar raporu](README.md) · [Skill kaydı](skill-kaydi.md) · [Referanslar](referanslar.md)

**Sürüm** f353a1b13e4bd58f4a2cad20a4e05e916bcca3b9, 19 Aralık 2026. macOS, derlenmiş Electron 45.5.0, gizli ve odak almayan pencereler. Uygulama davranışı değiştirilmedi. Proje, kullanıcı verisi ve AI yanıtları geçici ve yapay. Görüntülerde görünen dosyalar ve kimlikler test verisi. Paketli dağıtım, fiziksel Retina ekran geçişi, gerçek AI, insanlarla okunurluk, renk doğruluğu ve uzun kullanım ölçülmedi. Bunlar sonuçların sınırıdır.

## Ne yaptım?

- [verify-gameartcraft](../../../../.claude/skills/verify-gameartcraft/SKILL.md) ile native ve desktop derlemesi. İlk açılışta yerel Electron paketinde framework bağlantıları eksikti. Paket checksum'unu doğrulayıp önbellekteki aynı arşivi yeniden açtım. Sonraki ana koşuda 24 geçti, fixture isteyen bir test atlandı. [Seed](../../../../.claude/skills/verify-gameartcraft/audits/viewport-audit/seed.ts) ile 1 sağlam ve 2 hasarlı kayıt oluşturdum. Ayrı [hasar yolculuğu](../../../../.claude/skills/verify-gameartcraft/journeys/damaged-records.verify.ts) da geçti. Toplam 25 farklı yolculuk. Bir işlevin tamamlanması kolay öğrenildiği anlamına gelmez.
- [Denetimler](../../../../.claude/skills/verify-gameartcraft/audits) için ayrı ux-audit derlemesi. 105 sahne üretildi. Jobs rail 23, detay 25, onay 17, bağlantı 21, editör 19. Bunlar veri sınırında kurulmuş durumlar. Gerçek bağlantı kopması üretildiği sonucunu çıkarmıyorum.
- Tüm ara genişlik serisini ilk 382 ölçümden sonra durdurup tüm akışlarda dört ana ölçüye geçtim. [38 yüzey × 4 ölçüm](kanit/ekran.csv) 760 × 550, 1100 × 760, 1440 × 900, 2560 × 1440. CSV'deki clipped, overlaps ve textCut birer aday sayısı. Kaydırılabilir içerik, bilerek kırpılan görsel ve sticky bölge yalancı pozitif üretebilir. Test yeşil olsa bile HD size aracının ilk fikstürde etkinleşmediğini kayıtta buldum. HD yolculuğuna aynı ölçümü geçici olarak ekleyip dört boyutu ayrıca çalıştırdım. Böylece 39 yüzeyde 156 örnek elde edildi. [HD 1100](kanit/hd-dar.png) görüntüsünde Contain/Cover metni sabit Prepare satırının altında kalıyor. Kaydırma var. Kontrolün ulaşılamaz olduğuna kanıt değil.
- 13 yolculuğu yeniden çalıştırıp 63 anın DOM stilini okudum. Bunun için yolculukların geçici kopyalarında çekim öncesi document.fonts.ready sonrasında doğrudan metin düğümü içeren, boyutu olan, pencerenin düşey aralığıyla kesişen öğeleri saydım. sr-only sınıfı ve devre dışı alt ağaçlar hariç. Aynı anda açık panelin arkasında kalan, yatayda kırpılan veya kaydırıcının kısmen gizlediği metinler sayılabilir. Bu bir tipografi envanteri. Gözle okunan sözcük sayısı veya birbirinden bağımsız 63 kullanıcı değil.
- Referansları [Paper Foundations](https://app.paper.design/file/01M8V0XST8H6PV3H7BSVM1S3FB/p-U-0), [Components](https://app.paper.design/file/01M8V0XST8H6PV3H7BSVM1S3FB/p-T-0) ve 00–10 dosyalarının artboard haritalarıyla karşılaştırdım. Typography, 04.1, 05.2, 07.1 ve 08.1'i görüntü olarak da inceledim. Tüm Paper durumlarında piksel eşitliği iddiası yok. Tasarım haritasının eski No-Go ifadesi ile [güncel yerel geliştirme kararı](../../../references/ai-access-validation.md#kullanım-izni) farklı. Gerçek sağlayıcı kullanmadım.

## Küçük yazının dağılımı

| Örnek, 1440 × 900 | Toplam | 12 px altında | 12 px ve altında | Karar riski |
|---|---:|---:|---:|---|
| [Boş proje](kanit/bos.png) | 38 | 2 | 20 | İlk eylemler ana metinden ayrılıyor. |
| [Generate, Alevli](kanit/uret.png) | 50 | 8 | 36 | İlk isteğin doğrulama yapacağı bilgisi 11. |
| [Karşılaştırma](kanit/karsilastir.png) | 91 | 18 | 59 | Seçili, 1:1 ve durum sayıları küçük. |
| [Başarısız S4 seçili](kanit/is.png) | 71 | 8 | 36 | Bir yeniden denemenin kapsamı dikkat istiyor. |
| [Grid uygulanmış](kanit/editor-grid.png)¹ | 74 | 21 | 50 | Kaydedilen ölçü 10, durum 11. |
| [Onay paneli](kanit/onay.png) | 66 | 17 | 44 | Preview · not applied 11. |
| [Etiketli sonuç](kanit/ara.png) | 72 | 14 | 48 | Hangi sürümün yazılmadığı önemli. |
| PNG Export, Knight 32 | 130 | 33 | 68 | Görüntü alanının ölçüsü, farkı ve marjı bir arada. |
| Bağlantı, CLI yok | 53 | 1 | 11 | Aynı tema içinde daha açık bir eylem sırası mümkün. |

¹ Ölçüm geniş pencereden. Bağlantı aynı aracın dar pencere örneğidir. Boyutları dosyadan ayrıca doğrulamak için [Editor CSS](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor.css), [Generate CSS](../../../../apps/desktop/src/renderer/features/generation/ui/generation-composer.css) ve [Library CSS](../../../../apps/desktop/src/renderer/features/library/ui/library-gallery.css).

## Ton ve kontrast

[Token kaynağı](../../../../packages/ui/src/styles/globals.css). sRGB kanallarını doğrusal ışığa dönüştürüp Y = 0,2126 R + 0,7152 G + 0,0722 B ile (Y açık + 0,05) / (Y koyu + 0,05) oranını kullandım. Aşağıdakiler düz opak çiftler. Otomatik DOM taramasında en yakın opak ata üzerinden bakılan etkin düz metin çiftlerinde 4,5 altı örnek çıkmadı. Bu yöntem overlay, alfa, resim üzeri metin, placeholder, anti-aliasing veya tüm pseudo durumları kapsamaz.

| Çift | Oran | Karar |
|---|---:|---|
| #F2F2F2 / #232323 | 14,04 | Her yazıyı beyazlaştırmak hiyerarşi kaybettirir. |
| #C9C9C9 / #232323 | 9,49 | Açıklama için yeterli rezerv. |
| #9E9E9E / #232323 ve #333333 | 5,87 ve 4,72 | İkinci çiftin payı dar. Panel açılırsa etiketi birlikte kontrol et. |
| #ABABAB / #333333 | 5,50 | Mevcut rampadan ara seçenek. |
| #191919 / #232323, #232323 / #2A2A2A | 1,12 ve 1,09 | Bölgeyi ayırmak için başlık, aralık ve hizalama gerekiyor. |
| #232323 / #333333, #333333 / #404040 | 1,24 ve 1,22 | Çizgi tek durum işareti olmasın. |
| Dark, Mid, Light dama çiftleri | 1,33 / 1,35 / 1,24 | Desen algısı küçük sprite detayıyla rekabet edebilir. Bunlar temel token'lar, her görüntüleyicide üç düğme olduğu anlamına gelmiyor. |

**Alan ölçümü.** 1440 × 900 orijinal PNG'lerde 8 bit RGB için en yüksek kanal 65'ten küçük ve kanallar arası fark en çok 5 ise koyu nötr saydım. [Başlangıç](kanit/baslangic.png) %65,0 · [palet](kanit/palet.png) %67,6 · [karşılaştırma](kanit/karsilastir.png) %90,6 · [S4](kanit/is.png) %95,3 · [arama](kanit/ara.png) %95,4 · [Generate](kanit/uret.png) %96,9 · [boş proje](kanit/bos.png) %97,8. Tüm kare dahil, sanat ve arayüz ayrılmadı. Eşik tarafımdan seçildi. Koyu alanı azaltma kotası değil. Aynı sistemde görsel içeriğin varlığının etkisini ve boş durumların neden önemli olduğunu gösteriyor.

## Pencereye sığan araçlar resmi örtebilir

[Ham özet](kanit/dock.csv) · [Ölçüm kodu](../../../../.claude/skills/verify-gameartcraft/audits/variants-editor-dock/dock.audit.ts) · [Ürün CSS'i](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/editor.css#L479). İlk açılışta worker bekleme süresi aşıldı. Yeniden koşu geçti. Dört sahne × dört yerleşim × beş boyut. Ekrandaki araç kutusu ile canvas dikdörtgeninin düşey kesişimini veriyorum. Bu, kapatılan sanat pikseli oranı değil.

| Pixel Inspect 760 × 550 | Satır | Tuvalle kesişim | Başlangıçta görünmeyen araç | Sağ panel yüksekliği |
|---|---:|---:|---:|---:|
| [Mevcut](kanit/current.png) | 3 | 104 px | 0 | 348 px |
| [Kompakt](kanit/compact.png) | 1 | 0 | 0 | 348 px |
| [Ayrı satır](kanit/dock-row.png) | 1 | 0 | 0 | 276 px |
| [Kaydırma](kanit/scroller.png) | 1 | 0 | 4 | 348 px |

Mevcut tasarımda pixel Inspect, Grid ve Eraser için 760, 901, 1000, 1001, 1440 genişliklerinde sırasıyla 104, 104, 48, 48, 0 px. HD Inspect'te 104, 104, 0, 0, 0. Dokuz aracın klavye denetiminde dört varyantta da kaçırılan araç yok. [Deneme CSS'i](../../../../apps/desktop/src/renderer/features/_variants/editor-dock/variants.css) 1000'de bitiyor. Tüm seçeneklerde 1001'de tekrar örtüşme var. Hiçbirini aynen teslim etmem. [Normal derlemede Grid](kanit/editor-grid.png) de sorunu gösteriyor.

## Onay durumları

| Eski önizleme | Yazma hatası | Sonuç teyitsiz |
|---|---|---|
| ![Güncellemeye yönlendiriyor](kanit/11-stale.png) | ![Kayıt başarısız](kanit/16-write-failed.png) | ![Teyit yok ancak değişmedi diyor](kanit/17-unconfirmed.png) |

[approvalFailure](../../../../apps/desktop/src/renderer/features/candidates/ui/candidate-approval.tsx#L348) ve [approvalFootnote](../../../../apps/desktop/src/renderer/features/candidates/ui/candidate-approval.tsx#L596) aynı belirsizliği farklı kesinlikte anlatıyor. Görülen metin sorunu. Gerçek veri kaybı veya çift yazma tespiti değil.

## Hareket ve süreklilik

[interrupt-ui](../../../../.claude/skills/verify-gameartcraft/audits/interrupt-ui/interrupt.audit.ts) geçti. Normal hızda proje menüsü ve çıkış teyidi %30 kapatma örneklerinde jumped işareti çıktı. Yavaşlatılmış karşılıklarında çıkmadı. Azaltılmış harekette doğrudan kapanış ve beş hızlı sekme değişiminde beklenen son yüzey görüldü. Test yükü ve kare örneklemesi sonucu etkileyebilir. Doğrudan animasyon hatası ilan etmiyorum.

[Layout shift](../../../../.claude/skills/verify-gameartcraft/audits/fix-layout-shift/shifts.audit.ts) 1440 × 900'de arama ve raf filtresinde kullanıcı girdisine yakın tekil 0,12286 değerleri verdi. Yakın girdi işaretlenmeyen örnekler arasında Jobs filtresi 0,05843, Apply grid 0,04090, soğuk proje açılışı 0,01943, slot gelişi 0,00309. Bunlar tekil layout-shift girdileri, sayfa CLS puanı veya algılanan gecikme değil. Önce işlem sonrası Apply ve filtre kontrollerinin yerini sabitlemeyi test et. Girdiyle talep edilmiş tüm içerik değişimini animasyonla düzeltmeye çalışma.

## Doğrulama özeti

- bun run verify geçti. Format, lint, tip denetimi, 51 dosyada 296 Vitest testi, Rust fmt, Clippy ve workspace testleri çalıştı. Rust sonuç satırlarında 233 geçen ve 10 ignored var. Gerçek sağlayıcı, özel ortam, performans ve harici disk testleri dahil atlananları geçmiş saymıyorum.
- Layout shift 8/8, Library inspector 8/8, dock 1/1, state-machine 1/1, interrupt-ui 1/1. 1100 × 760'ta arama ve raf filtresindeki girdiye yakın örnekler 0,18111'e çıktı. Editör ve çıktı yolunda yakın girdi işareti olmayan export örneği 0,04635. Geçen otomasyonların içinde de yukarıdaki görsel bulgular var.
- Geçici ölçüm kodu ürün kaynaklarına eklenmedi. Karşılaştırma için saklanan 38 PNG, iki CSV ve model metinleri bu klasörde. Rapor görüntülerini renk ya da piksel doğruluğu için incelerken orijinali açın. Markdown'ın sığdırdığı önizleme küçük desenleri değiştirebilir.
- Yeniden koşmak için önce repo kökünde bun run build:desktop, ardından [doctor ve yolculuk adımlarını](../../../../.claude/skills/verify-gameartcraft/SKILL.md) kullanın. Denetim derlemesi için bun --filter @gameartcraft/desktop build --mode ux-audit gerekir. Her denetim için ayrı mutlak UX_OUT ile ilgili playwright.config.ts dosyasını seçin. Dört ana ölçü VA_QUICK=1 ile alındı. Dock için VD_IMGS, viewport testinin ürettiği fixtures dizinidir. İlk viewport koşusunda HD size devre dışı kaldığından [HD yolculuğunda](../../../../.claude/skills/verify-gameartcraft/journeys/hd-art.verify.ts) hd-source-and-target-sizes adımında aynı resize ve measure çağrılarını kullandım.
