# 03 — Decide the Frame Generation Strategy

**What to build:** Sheet-first, ortak palet/ölçek/pivot ve yalnız hatalı kareyi yenileme varsayılan yöntemdir. Onaylı şövalye ile tekli ve sheet yaklaşımı ürün akışında doğrulanır, istisnalar ve onay sınırı yazılı kaydedilir.

**Blocked by:** Yok.

**Status:** verified — bounded sheet-first strategy accepted for 22.01 (26 Dec 2026)

**Teknik referans** [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — onaylı karakteri referans olarak kullanan üretim.

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Onaylı şövalyeyle yürüyüş klibi hem kare kare hem tek sheet isteğiyle üretilir ve çıktılar kaydedilir.
- [x] Her yol için karakterin kareler arasındaki görünüm tutarlılığı, AI istek sayısı ve tek kareyi yeniden üretebilme imkânı karşılaştırılır.
- [x] Yazılı karar seçilen yolu ve tutarlılık yöntemini içerir; açık kararlar belgesindeki madde güncellenmek üzere işaretlenir.
- [x] Sheet-first ile ayrı kare üretimini ürün akışında karşılaştır; ortak palet, ayak/root hareketi, loop eşitliği ve piksel kilidinin tam/kısmi/başarısız sonuçlarını ayrı kaydet.
- [x] 64×64 sheet-first örneğinde kaynak keypose sayısı ile playback hücre sayısı ayrı, ground/root offset ve loop son-ilk karşılaştırması kayıtlıdır. Tam, ölçekli ve kısmi baş kilidi ayrı; uygun olmayan çekirdek otomatik onaylanmaz.

## Yerel ürün deneyi

Windows x64 ve Codex CLI 0.180.0 ile mevcut App-server oturumu kullanıldı. Onaylı şövalyenin aynı Revision'ı her Generation Job'a referans oldu. Sheet için bir, dört ayrı poz için dört, her yolun ikinci pozunu yenilemek için birer istek yapıldı. Yedi Job'un her biri bir Attempt ile tamamlandı ve doğrulanmış PNG döndürdü. Sağlayıcı gözlenen referans bildirimi göndermedi. Ürün kayıtlarındaki gönderilen referans SHA-256 değeri onaylı Revision ile eşleşti. [Kaynaklar, iş özeti ve tekrar çalıştırma](../../../../../crates/core/tests/fixtures/animation-strategy/README.md)

| Ölçüm | Sheet-first | Kare kare |
| --- | --- | --- |
| İlk üretim + yenileme | 1 + 1 istek | 4 + 1 istek |
| Görsel tutarlılık | Dört pozda miğfer, tüy, kalkan ve kılıç aynı görünüme ve ölçeğe yakın. Ayaklar temas ve geçiş fazlarında değişiyor. | Aynı şövalye işaretleri seçiliyor. Sağ temas pozu daha küçük, başı yan dönük ve vizörü camgöbeği. Diğer pozlarda kalkan biçimi ve zırh ayrıntıları da değişiyor. |
| Ortak palet | İlk dört 64×64 pozda 790–814 görünür RGB. Onaylı sekiz renge ürün Palette Remap ile eşlendi. | İlk dört 64×64 pozda 681–850 görünür RGB. Aynı sekiz renge eşlendi. Renk eşleme sağ temas pozunun yönünü ve ölçeğini düzeltmedi. |
| Kaynak poz ve oynatma hücresi | 4 özgün keypose. Her poz iki hücre tutuldu, toplam 8 oynatma hücresi. | 4 ayrı Source, aynı 8 oynatma hücresi. |
| Ground satırı ve offset | Dört pozda satır 54. Ortak 54'e göre offset `[0, 0, 0, 0]`. | Satırlar `[60, 61, 55, 62]`. Aynı 54'e göre offset `[+6, +7, +1, +8]`. |
| Root ve offset | Kemer tokası işareti dört pozda `(33,39)`. İlk poza göre `(0,0)`. | Elle işaretlenen toka merkezleri `[(32,40), (34,40), (33,40), (33,39)]`. İlk poza göre offset `[(0,0), (+2,0), (+1,0), (+1,-1)]`. |
| Loop son–ilk | 680 RGBA pikseli ve 66 silüet pikseli farklı. Ardışık karşılaştırmalar 610–634 RGBA pikseli. Ground ve root farkı sıfır. | 1.804 RGBA pikseli ve 534 silüet pikseli farklı. Ardışık karşılaştırmalar 1.646–1.865 RGBA pikseli. Son–ilk ground farkı +2, root farkı `(+1,-1)`. |
| Yenileme | Yerel deneme yalnız ikinci pozu değiştirdi. Poz başına RGBA farkı `[0, 1302, 0, 0]`. Yeni pozun ground'u +2, tokası `(0,+2)` kaydı ve yüksekliği 51'den 47 piksele indi. | Poz başına RGBA farkı `[0, 1679, 0, 0]`. Yeni pozun ground'u −3, tokası `(-1,-1)` kaydı ve miğfer yönü değişti. |

Koordinatlar 64×64 hücrenin sol üstünden, sıfır tabanlıdır. Toka görsel root işaretidir. Ground, alfa ≥128 olan en alt satırdır. Loop karşılaştırması aynı hücre orijininde ve palet eşlemesinden sonra yapıldı. Son ve ilk poz farklı fazlardır. Bir döngüde son–ilk geçişinin kimliği, basışı ve kadansı korunmalıdır. Yan yana önizlemede sheet hücreleri arasında kesilme veya karışma görülmedi. Palette Remap düşük alfalı ayrık benekleri daha görünür yaptı. Alfa ve kenarlar ayrıca incelenmeli. [Görsel karşılaştırma](../../../../../crates/core/tests/fixtures/animation-strategy/comparison.png) · [64×64 oynatma hücreleri](../../../../../crates/core/tests/fixtures/animation-strategy/playback-64.png) · [Piksel ölçümleri](../../../../../crates/core/tests/fixtures/animation-strategy/comparison.json)

### Baş çekirdeği denemeleri

Her yolun ilk pozuna onaylı Revision'dan alınan baş maskesi uygulandı. Tam deneme, 64×64 hedef için hazırlanan 2× canonical maskeyi integer translation ile birebir kopyaladı. Ölçekli deneme aynı maskeyi nearest ile yeniden boyutlandırdı. Kısmi deneme yalnız vizör içini kopyaladı. Ölçüm, kopyalanan pozitif alfa piksellerinin alıcı pozun alfa ≥128 silüeti dışında kalan kısmını verir.

| Baş kilidi | Sheet-first | Kare kare |
| --- | --- | --- |
| Tam | 59/512 piksel dışarı taştı. Baş ve tüy silüeti uyumsuz. | 43/512 piksel dışarı taştı. Miğferin dış hattı uyumsuz. |
| Ölçekli | 85/501 piksel dışarı taştı. Bu ölçüde uyumsuz. | 32/465 piksel dışarı taştı. Bu ölçüde uyumsuz. |
| Kısmi | 6/160 piksel dışarı taştı. Vizör birleşimi elle inceleme gerektiriyor. | 0/160 piksel taştı. Geometrik olarak sığdı. Vizör biçimi ve göz rengi değiştiği için kullanıcı incelemesi gerekiyor. |

Maskelerin dışındaki RGBA iki yolda da birebir korundu. Dışarı taşan tam ve ölçekli denemeler reddedildi. Kısmi deneme bir inceleme önizlemesi olarak kaldı. Yön veya çekirdek uyuşmazlığı otomatik onaylanmaz. [Baş kilidi önizlemeleri](../../../../../crates/core/tests/fixtures/animation-strategy/head-lock-trials.png)

## Karar

22.01 için 64×64, tek görüşlü yürüyüşte sheet-first kullan. Eşit hücre ve aralık iste. Alfa ve hücre sınırlarını denetle, kesilen veya karışan pozu reddet. Poz sırasını, ortak ölçeği ve onaylı paleti koru. Root ile ayak baseline'ını ayrı hizala. Loop son–ilk geçişini incelemeye aç. Kaynak pozları ve oynatma hücrelerini ayrı say.

Yerel düzenleme ile giderilemeyen bozuk bir poz için aynı onaylı Revision ve o poza özgü tarifle bir istek yap. Yenilemeyi ayrı Candidate olarak incele ve yalnız seçilen poz onaylanırsa değiştir. Diğer pozlar RGBA ve sıra bakımından aynı kalır. Kesilen veya karışan hücreler güvenle ayrılamıyorsa sheet'i reddet. Uygun tek bir eksik poz varsa hedefli üretim uygundur. Tüm klibi kare kare üretmek bu denemedeki ölçek, yön ve kimlik farkları nedeniyle varsayılan yol değildir.

Sabit görüşte tam, ölçekli ve kısmi baş kilidini ayrı önizlet. Geometri ve kimlik uyumunu incelemeden maskeyi uygulama. Hareket ve karakter kimliği için kullanıcı onayı iste. Bu tek şövalye koşusu stratejiyi destekler. Serbest hareket, farklı yön ve her yenilemenin görsel kabulü ayrı örnek gerektirir. [Açık kararlar](../../../../prd/open-decisions.md)

## Doğrulama

App-server ön bağlantı denetimi ve yedi istekli gerçek deney başarılı. Çevrimdışı replay iki testi geçti. Kayıtlı görseller ve ölçümler yeniden üretilip karşılaştırıldı. `bun run verify` Windows'ta geçti. Unix'e özgü testler ve paketli Electron bu koşuda çalışmadı.

[Phase Specification](../spec.md)
