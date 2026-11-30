# GameArtCraft — Referans araştırması

Araştırma tarihi: 28 Kasım 2026. Bu belge seçili 16 ürünün derinlemesine doküman araştırmasını ve daha önceki keşif notlarını tek yerde toplar. Ana liste [README](README.md), özellik seçimi ve rakiplerin farklılaşan uygulama biçimleri [tek özellik havuzunda](feature-catalog.md), ürün kararları ise [PRD](../prd/vision.md) altında tutulur.

## Okuma rehberi

- Öncelikli kapsam: ana listede kullanıcı tarafından seçilmiş 16 ürün. Her birinin birincil kaynakları ilgili bölümünde bulunur.
- Önceki geniş keşif turları aşağıda arşiv olarak korunur; bunlar seçili ürünlerle aynı derinlikte incelenmiş değildir.
- **Hiçbir uygulama kurulup çalıştırılmadı, hesap açılmadı veya görsel üretimi yapılmadı.** Buradaki özellikler ürünlerin resmî siteleri, dokümanları ve depolarında belgelenmiştir; kullanılabilirlik veya kalite testi değildir.
- Beta, erken erişim, yol haritası ve kaynak çelişkileri ayrı işaretlenir. Belgelenmemiş özellik, kesinlikle yok anlamına gelmez.
- Fiyat ve limitler araştırma gününe aittir; kredi/token birimleri eşdeğer değildir.

## Kanıt düzeyi ve yeniden doğrulama yöntemi

Bu derinleştirme turunda üç farklı kanıtı ayırıyoruz:

- **Dokümante (T):** Resmî yardım sayfası, kullanım kılavuzu, API şeması veya resmî depo kaynak kodu özelliği açıkça tarif ediyor. Kaynak kodunun bulunması, ilgili sürümün çalıştırıldığı anlamına gelmez.
- **Tanıtım / duyuru (P):** Ürün sayfasında örnek, demo, beta veya gelecekteki özellik olarak gösteriliyor; erişilebilirliği ve gerçek sonuçları ayrıca kontrol edilmeli.
- **Bilinmiyor:** İncelenen kaynaklarda yeterli bilgi bulunmadı, bağlantı başka içeriğe yönlendirdi veya özellik hesap/ücret/uygulama çalıştırma gerektiriyor.

Ek notlarda **Ç** kaynak çelişkisi veya yorum, **statik kaynak incelemesi** ise belirli depo sürümündeki kod kanıtı anlamına gelir.

Bir özelliğin belgelenmiş olması, çıktı kalitesinin veya tüm varyantlarının doğrulandığı anlamına gelmez. Erişim durumu ve ürün davranışı farklı şeylerdir.

### Mevcut kaynak bağlantılarının denetimi (28 Kasım 2026)

Arşiv dışındaki mevcut 201 benzersiz HTTP(S) bağlantısı salt okunur GET isteğiyle, yönlendirmeler takip edilerek kontrol edildi. 195 bağlantı son durumda HTTP 200 döndürdü; bunların birinde hedef makale yerine akademi ana sayfasına yönlendirme görüldü. Altı bağlantı doğrudan MCP protokol uç noktasıydı; normal sayfa gibi açılmadılar. GET sonucu, servisin MCP istemcisiyle çalışmadığını kanıtlamaz.

| Bağlantı | Sonuç | Yorum |
| --- | --- | --- |
| [PixelLab MCP](https://api.pixellab.ai/mcp) | 405 | Protokol uç noktası; doküman erişilebilir |
| [SpriteLab MCP](https://spritelab.dev/mcp) | 405 | Protokol uç noktası; doküman erişilebilir |
| [Sprixen MCP](https://api.sprixen.com/v1/mcp) | 401 | Kimlik doğrulaması gerekir |
| [Retro Diffusion MCP](https://mcp.retrodiffusion.ai/mcp) | 405 | Protokol uç noktası |
| [Sprite AI MCP](https://www.sprite-ai.art/api/mcp) | 401 | Kimlik doğrulaması gerekir |
| [Ludo.ai MCP](https://mcp.ludo.ai/mcp) | 404 | GET ile doğrulanmadı; işlevsel MCP bağlantısı denenmedi |
| [Scenario motor entegrasyonu](https://learn.scenario.com/integrations/game-engine-plugins) | 200, akademi dizinine yönlendirme | Arama indeksindeki makale görülebildi; ek doğrulama için [resmî SSS](https://help.scenario.com/articles/1129045411-frequently-asked-questions-faq) ve [Unity kaynak deposu](https://github.com/scenario-labs/Scenario-Unity) |
| [Ludo.ai hizmet koşulları](https://ludo.ai/terms-of-service) | 200, PDF yönlendirmesi | Hizmet koşulları belgesine ulaşılıyor |

Derinleştirme sırasında eklenen 33 benzersiz bağlantı da kontrol edildi: tamamı HTTP 200 döndürdü; Scenario Unity deposu [yeni depo adresine](https://github.com/scenario-labs/unity-plugin) yönlendirildi. Böylece bu turda toplam 234 farklı bağlantı için erişim sonucu alındı.

Bu denetim yalnız erişim durumunu ölçer; HTTP 200 yanıtı, JavaScript ile oluşturulan içeriğin tamamının veya iddia edilen özelliğin doğrulandığı anlamına gelmez.

## Seçili ürünler

## 1. PixelLab

### Konumlandırma ve platform

- Pixel art oyun asset'i odaklı; işletmecisi İsveçli Pixel Heart AB. ([site](https://www.pixellab.ai/), [koşullar](https://www.pixellab.ai/termsofservice))
- Yüzeyler: Simple Creator (`/create`, masaüstü ve mobil), Characters sayfası, tarayıcıda Pixelorama tabanlı editör (yalnız masaüstü), Aseprite eklentisi (v1.3+), barındırılan MCP, REST API v2, Python ve JavaScript SDK'ları. ([kullanım yolları](https://www.pixellab.ai/docs/ways-to-use-pixellab), [API](https://api.pixellab.ai/v2/docs), [Python SDK](https://github.com/pixellab-code/pixellab-python))
- Pazarlama: "10 kat hızlı" ve "3.000+ bağımsız geliştirici". ([site](https://www.pixellab.ai/))

### Üretim türleri

- 4/8 yönlü karakterler: insansı, dört ayaklı şablonlar (ayı, kedi, köpek, at, aslan) ve Pro Flash'ta iskeletsiz özel gövde. Tek yönlü nesneler (16–256 px, 4/16/64 aday ve seçim) ile 8 yönlü nesneler. ([MCP dokümanı](https://api.pixellab.ai/mcp/docs))
- Görsel modelleri: Pixen (512² alana kadar), PixFlux (400²), BitForge (200²), Pro (aday seti), Pro Flash (16–256); görsel→pixel art. ([MCP dokümanı](https://api.pixellab.ai/mcp/docs), [görsel→pixel art](https://www.pixellab.ai/docs/tools/image-to-pixel-art))
- Harita: top-down Wang ve yandan görünüm tileset'leri, izometrik tile, Tiles Pro (hex, oblique vb.), yol tile'ları, bina kitleri, Map Workshop haritaları, mobilyası ayrılabilen odalar, harita nesneleri. ([Tiles Pro](https://www.pixellab.ai/docs/tools/create-tiles-pro), [harita](https://www.pixellab.ai/docs/tools/create-map))
- UI panelleri ve durumları, pixel font (atlas + TTF), portre, konuşan GIF / dudak senkronu, normal map. ([UI](https://www.pixellab.ai/docs/tools/create-ui-elements-pro), [MCP dokümanı](https://api.pixellab.ai/mcp/docs))
- VFX (yönlü projektil dışa aktarımı dahil), döngülü müzik ve ses efekti; müzik/SFX Tier 2+ ister. ([VFX](https://www.pixellab.ai/pixel-art-vfx-generator), [MCP dokümanı](https://api.pixellab.ai/mcp/docs))
- AI Game Builder: sohbetten Phaser 4 + TypeScript tarayıcı oyunu, `*.pixellab.run` yayını ve çok oyunculu destek; Tier 1+. Uygulama metinlerinde deneysel olarak etiketli. ([Game Builder](https://www.pixellab.ai/ai-game-builder))

### Stil ve proje bağlamı

- Stil referans görselleri, palet (2–256 hex) veya zorlanan palet görseli, bakış açısı (oblique beta), outline/shading/detay ipuçları, başlangıç görseli. Pro Flash stil çapasında palet, outline, detay ve gölgeleme ayrı açılıp kapatılabilir; karakterden karaktere stil aktarımı (`style_character_id`). ([tutarlı stil](https://www.pixellab.ai/docs/tools/consistent-style), [renk](https://www.pixellab.ai/docs/options/color), [MCP dokümanı](https://api.pixellab.ai/mcp/docs))
- Oyun projeleri, klasörler, asset'i projeye ekleme ve etiketler (en çok 20). Proje genelinde otomatik uygulanan bir stil kılavuzu incelenen kaynaklarda bulunamadı. ([MCP dokümanı](https://api.pixellab.ai/mcp/docs))

### Animasyon

- Şablon klipler, metinden animasyon v3 (4–16 çift kare, ≤256 px), PixMiniMax (**beta**, 4–40 kare), Skeleton v3 (**beta**, 3–15 kare, özel rig, iskelet tahmini). ([MCP dokümanı](https://api.pixellab.ai/mcp/docs), [iskelet](https://www.pixellab.ai/docs/tools/animate-with-skeleton))
- Animasyondan animasyona aktarım, interpolasyon, animasyon düzenleme, kıyafet aktarımı, yön aynalama, karakter durumları, 8 yöne döndürme. ([animation-to-animation](https://www.pixellab.ai/docs/tools/animation-to-animation), [interpolasyon](https://www.pixellab.ai/docs/tools/interpolation), [döndürme](https://www.pixellab.ai/docs/tools/rotate))

### Düzenleme ve son işlem

- Inpaint, metinle düzenleme, yeniden boyutlandırma, arka plan silme, unzoom, pixel art düzeltme, renk azaltma, canvas boyutu, reshape/re-pose. ([inpaint](https://www.pixellab.ai/docs/tools/inpaint), [edit](https://www.pixellab.ai/docs/tools/edit-image-pro), [reshape](https://www.pixellab.ai/docs/tools/reshape), [re-pose](https://www.pixellab.ai/docs/tools/re-pose))
- Ücretsiz, deterministik `pixelart_workbench` (inceleme, çizim, animasyon) ve sonucu asset'e kaydetme. ([MCP dokümanı](https://api.pixellab.ai/mcp/docs))

### Organizasyon ve geçmiş

- Karakter ve nesne kütüphaneleri, yeniden adlandırma, durum çoğaltma, aranabilir görsel galerisi; Aseprite'ta önceki ayarları yükleme. ([MCP dokümanı](https://api.pixellab.ai/mcp/docs), [kullanım yolları](https://www.pixellab.ai/docs/ways-to-use-pixellab))

### Dışa aktarma, entegrasyon ve MCP

- ZIP, spritesheet + JSON, `.aseprite`, GIF; harita için Godot 4 ZIP, Unity 6 `.unitypackage` ve PixelLab ZIP; tileset için Wang / Godot 3x3 düzenleri ve metadata; normal map için OpenGL/DirectX. ([MCP dokümanı](https://api.pixellab.ai/mcp/docs))
- MCP adresi `https://api.pixellab.ai/mcp`; "120'den fazla araç" ifadesi; Claude Code, Codex, Cursor, VS Code vb. İndirme bağlantıları kimlik doğrulaması istemez (UUID anahtar görevi görür). ([MCP](https://www.pixellab.ai/mcp), [MCP dokümanı](https://api.pixellab.ai/mcp/docs))

### AI erişimi ve fiyat modeli

- Abonelik: Apprentice $12/ay ($99/yıl), Artisan $24 ($220), Architect $50 ($500). ([plan uç noktası](https://api.pixellab.ai/get-subscriptions))
- Sitenin uygulama metinlerinde aylık 2.000 / 5.000 / 10.000 üretim limiti geçer; bazı araçlar birden fazla tüketir. Tier 1 ≤320², Tier 2 ≤512² ve 10 eşzamanlı iş, Tier 3 20 eşzamanlı iş. ([site](https://www.pixellab.ai/), [plan uç noktası](https://api.pixellab.ai/get-subscriptions))
- Ücretsiz deneme: 40 hızlı üretim, sonra günde 5 yavaş (en çok 20 birikir), ≤200², kart gerekmez; harita araçları yok. ([FAQ](https://www.pixellab.ai/docs/faq), [kullanım yolları](https://www.pixellab.ai/docs/ways-to-use-pixellab))
- API ayrıca USD krediyle çalışır (ör. 64² PixFlux $0,00793). ([API sayfası](https://www.pixellab.ai/pixellab-api))
- Ticari kullanım serbest; çıktılarla model eğitmek yasak. Programatik kullanım yalnız resmi API ile. Rusya, Belarus, İran ve Venezuela desteklenmiyor. ([koşullar](https://www.pixellab.ai/termsofservice), [FAQ](https://www.pixellab.ai/docs/faq))

### Ayırt edici özellikler

- İskelet tabanlı kontrol, Aseprite + web + MCP + API'nin birlikte sunulması, harita ve oda araçlarının genişliği, aynı serviste ses/müzik ve oyun oluşturucu.

### Belgelenmiş boşluklar ve belirsiz detaylar

- FAQ "açıkça belirtilmedikçe görsel saklanmaz" derken koşullar §3.4 bazı servislerde saklanabileceğini söylüyor; kütüphaneler ve MCP kılavuzu kalıcı saklama anlatıyor. ([FAQ](https://www.pixellab.ai/docs/faq), [koşullar](https://www.pixellab.ai/termsofservice))
- Deneme anlatımında API/MCP dahil görünürken "kullanım yolları" sayfası MCP için aktif abonelik gerektiğini söylüyor. ([kullanım yolları](https://www.pixellab.ai/docs/ways-to-use-pixellab))
- Tutarlı stil dokümanı 32 px'de 64 stil görseline kadar izin verirken MCP aracında sınır 1–4. Görsel→pixel art sayfasındaki limit cümlesi bozuk (Tier 1 iki kez geçiyor). ([tutarlı stil](https://www.pixellab.ai/docs/tools/consistent-style), [MCP dokümanı](https://api.pixellab.ai/mcp/docs))
- Uygulama metinlerinde 700, 20.000 ve 50.000'lik ek limit ifadeleri de var; kapsamları doğrulanamadı. `/pricing` sayfası 404; dokümanlar güncellemelerin gerisinde kalabileceğini kabul ediyor. ([doküman](https://www.pixellab.ai/docs))

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — Bağımlı iş grafiği:** Karakter kimliği üretim tamamlanmadan döner; animasyonlar aynı anda sıraya konabilir. Top-down tileset de taban tile kimliğini erkenden verir; örneğin deniz–kumsal üretiminin kumsalını sonraki kumsal–çim geçişinde yeniden kullanmak mümkündür. Bu, yalnız toplu üretim değil, yeniden kullanılabilir bağımlılık girdisi modelidir. Aynı hesabın MCP karakterleri Character Creator'da, tile'ları Map Workshop'ta görünür. [MCP teknik kılavuzu](https://api.pixellab.ai/mcp/docs)
- **T — Yön ve ölçü düzeltmesi:** Pro Flash karakter yolu 8 veya 2 yön destekler; 2 yön platformer için doğu/batı ve batı gerçekten yeniden çizilir, basit ayna değildir. Genel karakter yolu 4/8 yönlüdür. Standard karakter yolunda belirtilen boyut gövdeye uygulanır ve canvas yaklaşık %40 daha büyüktür; v3/pro'da boyut canvas içindir. Pro Flash özel boyut beta ve iki eksen de 4'ün katıdır. 16×16 doğal preset deneysel. [MCP](https://api.pixellab.ai/mcp/docs)
- **T — Rig kararının maliyeti:** İskeletsiz custom gövde normal metin veya PixMiniMax ile hareketlendirilir; şablon klip ve skeleton-v3 kullanılamaz. Gövde şablonu sonradan değiştirilemiyor. Standart modelin seed girdisi yok; Pro Flash'ın var. [MCP](https://api.pixellab.ai/mcp/docs)
- **T — Maliyet ve palet sınırı:** Pro Flash ilk görüntü ve döndürme ayrı fiyatlanır; mevcut ilk kareyle yalnız dönüş bedeli. Ücretsiz capabilities aracı ölçüye göre ücretin parçalarını gösterir. 48×80, 64×64 ve 96×96 örneklerinde toplam 8 yön bedeli sırasıyla 6/6/7 üretimdir. Palet kilidi araç tarafından çizilen pikseller için geçerli, kullanıcının hazır yön piksellerini değiştirmez; standart modlu karakter/top-down tileset/nesne animasyonu palet parametresi için pro ister. [MCP](https://api.pixellab.ai/mcp/docs)
- **Bilinmeyen:** Hesap içindeki gerçek kuyruk önceliği ve başarısız bağımlı işlerin otomatik yeniden denenmesi, model sonuç tutarlılığı, editörün canlı kullanım davranışı test edilmedi. Ücretsiz deneme ve saklama çelişkileri mevcut araştırmadaki gibi açık kalıyor.

### Erişim boşluklarının yeniden incelenmesi

- **T — Fiyat:** [Kamusal plan listesi](https://api.pixellab.ai/get-subscriptions) aylık 12/24/50 ve yıllık 99/220/500 USD değerlerini doğruluyor; açıklama alanı boş, kota bilgisi yok. 700/20.000/50.000 gibi ek kota metinlerinin kapsamı kesinleşmedi.
- **Ç — Free/MCP:** [Ana sayfa](https://www.pixellab.ai/) denemede API ve MCP'yi listelerken [erişim kılavuzu](https://www.pixellab.ai/docs/ways-to-use-pixellab) MCP için aktif abonelik şartı koyuyor. [VFX sayfası](https://www.pixellab.ai/pixel-art-vfx-generator) webde Free/Lite sanatçısına izin verirken MCP workbench'i abonelere ücretsiz tanımlıyor. Ücretsiz web erişimini ücretsiz MCP hakkıyla eşitlememek gerekir.
- **T — Saklama ayrımı:** [FAQ](https://www.pixellab.ai/docs/faq) istisnaları zaten tanımlıyor; 30 Ekim tarihli [gizlilik metni](https://www.pixellab.ai/privacypolicy) hata ayıklama, kalite ve hizmet geliştirme gibi amaçlarla girdilerin/çıktıların saklanabileceğini, bunun ilgili UI/dokümanda bildirileceğini yazıyor. [MCP sayfası](https://www.pixellab.ai/mcp) sonuçların hesap kütüphanesine kaydedildiğini açıkça belirtiyor. Bu, genel kuralın belgelenmiş bir istisnası; mutlak saklamama garantisi değil. Sayısal saklama süresi ve abonelik sonu kütüphane yaşam döngüsü halen bilinmiyor.

---

## 2. SpriteLab

### Konumlandırma ve platform

- Pixel art oyun asset'i; web uygulaması, REST API (`/api/v1`, OpenAPI), MCP ve ücretsiz tarayıcı araçları. ([site](https://spritelab.dev/), [API](https://spritelab.dev/docs/api), [araçlar](https://spritelab.dev/tools))

### Üretim türleri

- Metinden sprite, görsel dönüştürme, Smart Transform, düzenleme, animasyon, arka plan (7680×4320'ye kadar, eskiz girdisi), reskin (300+ tema), micro sprite, tam ölçü üretimi, portre (≤6 ifade), sprite paketi (2×2–8×8), eşyayı karaktere birleştirme, 4/8 yön. ([site](https://spritelab.dev/), [paket](https://spritelab.dev/docs/api-pack), [arka plan](https://spritelab.dev/docs/api-backgrounds), [reskin](https://spritelab.dev/docs/api-reskin), [özel ölçü](https://spritelab.dev/custom-size-sprite-generator), [8 yön](https://spritelab.dev/8-direction-sprite-generator))
- Tileset (15 köşe / 17 kenar, top-down veya izometrik, iki arazi) ve 2:1 izometrik asset (footprint, yükseklik, pivot). ([tileset](https://spritelab.dev/ai-tileset-generator))
- UI kit (**erken erişim**): durumlar, 9-slice, mockup girdisi, HD veya pixel. ([UI](https://spritelab.dev/game-ui-generator), [UI API](https://spritelab.dev/docs/api-ui-kit))
- Epic/Mythic kalite kademeleri; alttaki modeller açıklanmıyor. ([fiyat](https://spritelab.dev/pricing))

### Stil ve proje bağlamı

- "Styles": tarifle (2 kredi, iki örnek sprite + palet + açıklama) veya kendi ≤6 sprite'ından stil panosu; renk, outline, gölgeleme ve pixel boyutunu uygular; `style_reference_id`. ([stil rehberi](https://spritelab.dev/guides/consistent-pixel-art-style), [API](https://spritelab.dev/docs/api))
- Kayıtlı paletler (≤60), palet kilidi, 1–40 sprite'ta geri alınabilir palet eşitleme. ([stil rehberi](https://spritelab.dev/guides/consistent-pixel-art-style))
- Proje veya klasör kavramı incelenen sayfalarda bulunamadı.

### Animasyon

- Standard (≤256 px, 2–16 çift kare) ve Pro (≤320 px, 3–16 kare); sabit kare seçeneği, asenkron üretim, strip + GIF + kareler. ([animasyon API](https://spritelab.dev/docs/api-animate), [sayfa](https://spritelab.dev/pixel-art-animation-generator))
- Ücretsiz kare kapatma, hız ve outline; paket veya yön setini birlikte animasyonlama; canvas payı ve prompt yeniden yazımı. ([animasyon API](https://spritelab.dev/docs/api-animate), [yürüyüş döngüsü](https://spritelab.dev/pixel-art-walk-cycle-generator))

### Düzenleme ve son işlem

- İsteğe bağlı maskeyle AI düzenleme, ≤4 varyant, siluet koruma; maske dışı piksellerin bayt düzeyinde aynı kaldığı söyleniyor. ([edit API](https://spritelab.dev/docs/api-edit), [editör](https://spritelab.dev/ai-sprite-editor))
- Ücretsiz yerel pixel editör: katman, kare, onion skin, renk rampaları, lint, pixel-perfect kalem, ayna, tile önizleme, mobil; ≤512 px. Ayrıca pivot editörü. ([editör](https://spritelab.dev/tools/pixel-art-editor), [pivot](https://spritelab.dev/tools/sprite-sheet-pivot-editor))
- Ücretsiz araçlar: grid düzeltme, arka plan silme, büyütme, sheet kesme/yapma, GIF↔sheet, PNG→SVG, palet ve dithering araçları, outline, gölge, seamless tile, normal map, pixel font vb. ([araçlar](https://spritelab.dev/tools))
- Aynı [ücretsiz araç kataloğu](https://spritelab.dev/tools) noise/pattern tile ve piksel daire/ellipse oluşturucularını ayrı yardımcı araç olarak listeliyor; bu işlevlerin tüm rakip editörlerde bulunduğu varsayılmamalı.

### Organizasyon ve geçmiş

- Bulut geçmişi plana bağlı: Free 5 (3 açık), Ranger 20, Knight 35, Paladin 200, Dragonlord sınırsız. API edit/reskin sonuçları otomatik kaydedilmiyor. Ücretsiz çıktılar paylaşımlı/münhasır değil, ücretli çıktılar özel. ([fiyat](https://spritelab.dev/pricing), [API](https://spritelab.dev/docs/api))

### Dışa aktarma, entegrasyon ve MCP

- PNG, sheet, GIF, `.aseprite`; tileset için Godot `.tres` ve Tiled `.tsx`; UI kit için atlas + JSON, Godot teması, Unity paketi, web loader. ([tileset](https://spritelab.dev/ai-tileset-generator), [UI API](https://spritelab.dev/docs/api-ui-kit), [Godot](https://spritelab.dev/guides/export-to-godot), [Unity](https://spritelab.dev/guides/export-to-unity))
- MCP: `https://spritelab.dev/mcp` (streamable HTTP, `sl_live_` anahtarı; claude.ai web için OAuth yok), dakikada 60 istek, otomatik kredi yükleme. ([MCP](https://spritelab.dev/docs/mcp))
- **Yol haritası:** Aseprite eklentisi "yakında"; zincirleme düzenleme API/MCP dokümanında "geliyor". ([API](https://spritelab.dev/docs/api), [MCP](https://spritelab.dev/docs/mcp))

### AI erişimi ve fiyat modeli

| Plan | Aylık | Kredi |
| --- | --- | --- |
| Squire | $0 | 25 + günde 5 |
| Ranger | $7,99 ($79,99/yıl) | 400 |
| Knight | $15,99 ($159,99) | 1.000 |
| Paladin | $29,99 ($299,99) | 2.500 |
| Dragonlord | $59,99 ($599,99) | 5.000 |

- Ek paketler süresiz: $5=200 … $100=5.500; aylık krediler devretmez. Ticari kullanım tüm planlarda. API/MCP satın alınmış ek krediyle her planda kullanılabilir; desteklenen aboneliklerde plan bakiyesinden kullanımın fiyat ek yükü Knight %50, Paladin %25, Dragonlord %0 (harcanabilir bakiye yüzdesi değil). Örnek Epic/Mythic maliyetleri: metin 1/6, tileset 10/30; animasyon Standard/Pro 20/30. ([fiyat](https://spritelab.dev/pricing))

### Ayırt edici özellikler

- Piksel düzeyinde korumalı maske düzenleme, yeniden kullanılabilir stil nesnesi ve toplu palet eşitleme, geniş ücretsiz araç seti.

### Belgelenmiş boşluklar ve belirsiz detaylar

- Ana sayfada Smart Transform "6 kredi", fiyat sayfasında 2/6. "Her mod her anahtara açık" ifadesi, tam ölçü modunun ücretli plan istemesiyle çelişiyor. ([site](https://spritelab.dev/), [fiyat](https://spritelab.dev/pricing))
- MCP dokümanı "on beş araç" derken tabloda daha fazlası listeleniyor. Pazarlama sayfası zincirleme düzenlemeyi var gibi anlatıyor, teknik doküman gelecekte diyor. ([MCP](https://spritelab.dev/docs/mcp), [editör](https://spritelab.dev/ai-sprite-editor))
- Karşılaştırma rehberleri ürünün kendi pazarlamasıdır.

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — Fiyatlandırma örneği:** Knight %50, Paladin %25, Dragonlord %0 **ek kredi maliyeti**, harcanabilir aylık kredi yüzdesi değil. Örneğin 20 kredilik animasyon sırasıyla 30, 25, 20 abonelik kredisi tutar. Knight ve üzeri plan bakiyesi önce kullanılır, Squire/Ranger yalnız satın alınmış bakiyeyle çalışır; plan bakiyesi yetmezse satın alınmış bakiye normal fiyatla kullanılır; iade aynı bakiyeye döner. [REST API — Billing](https://spritelab.dev/docs/api)
- **T — Ölçü modu:** Yalnız yükseklik verilmesi oranı korur; eski eşit width/height yolu kareye esnetir. exact hedef, native modelin doğal Piksel grid'i, crisp doğal grid'in hedefe en yakın tam katı; native modunda height dikkate alınmaz. advanced cleanup model piksellerini korumayı hedefler, classic eski akıştır. [REST API — Conventions ve generate](https://spritelab.dev/docs/api)
- **T — İzometrik yerleşim:** 32×16 veya 64×32 taban hücre, tanımlı ayak izi ve metreyle yükseklik seçeneği vardır. Pivot yer taban merkezine yerleştirilir; API PNG başlıklarında geri döner. İzometrik üretime olağan boyut/tuning uygulanmaz ve resize işlemi yapılamaz. Stil referans kimliği kullanılırsa direction parametresi yok sayılır. [REST API](https://spritelab.dev/docs/api)
- **T — Pipeline sözleşmesi:** Input PNG/JPG/WebP, en çok 10 MB ve 4096 px/eksen. generate/resize yanıtı doğrudan PNG, yeni uçlar base64 JSON. Asenkron animasyon başarısızsa otomatik kredi iadesi; reskin varyantlarının tek tek iadesi de mümkün. Otomatik yükleme varsayılan kapalı, satın alınmış bakiye 200 kredi altına düşerse ve ayar açılmışsa 10 dakikada en çok bir tahsilat. [REST API](https://spritelab.dev/docs/api)
- **Ç/Bilinmeyen:** Her modun plana ihtiyaç duymadığı iddiası aynı tabloda exact-size için Ranger+ notuyla çelişiyor. API özeti yalnız animasyonu asenkron tanımlıyor, UI kit iş durumu sorgusu da listeleniyor; UI kit teknik sözleşmesi ayrı değerlendirilmelidir. Gerçek maskeli düzenleme, kayıt, UI ihracı, zincirleme edit ve Aseprite eklentisi çalıştırılmadı.

### Erişim boşluklarının yeniden incelenmesi

- **T — UI Kit asenkron sözleşmesi:** [UI Kit API](https://spritelab.dev/docs/api-ui-kit) erken erişimde her hesabı kabul ediyor (normal API ödeme kuralları ayrı). Prompt ile Epic 3 + sheet başına 8, Mythic 8 + sheet başına 15 kredi; mockup konsept ücretini kaldırır. 1–3 sheet üst sınırı ve peşin azami rezervasyon; gerekmeyen/başarısız sheet bedeli iade. 45–90 sn, hesap başına 2 iş. Varsayılan HD, durumlar isteğe bağlı; pixel modunda 8–64 renk, ortak palet. HD parçalar varsayılan sabit, pixel panel/butonlar 9-slice; metin ve sayılar motorda eklenir. ZIP atlas/JSON, native ve ölçekli PNG, Godot Theme ve Unity paketi; webde dilim/sınır/isim düzeltip yeniden dışa aktarma. Örnek API yanıtında 12 kredi gösterilmesi açıklanan tarife ile tam uyuşmuyor; örnek tek başına fiyat kaynağı olamaz.
- **T — Aseprite:** [REST rehberi](https://spritelab.dev/docs/api) kapanışında eklentinin henüz yayımlanmadığı açık. PNG yanıt şemasının eklenti için sabitlenmiş olması veya [palet transferi sayfasındaki](https://spritelab.dev/tools/palette-transfer) plugin ibaresi dağıtım kanıtı değil.
- **P — Yeni özellik:** [2 Kasım fiyatlarına atıf yapan güncel SpriteLab rehberi](https://spritelab.dev/guides/best-ai-pixel-art-generators) Wardrobe'u Dragonlord erken erişim olarak tanıtıyor: mevcut base sheet'in düzen/ölçüsüne uyan giyim/saç/aksesuar katmanları, Aseprite dosyasına yeni katman veya ayrı PNG. Eklentiyle karıştırılmamalı; teknik sözleşme, genel yayın tarihi bilinmiyor.

---

## 3. SpriteCook

### Konumlandırma ve platform

- 2D oyun asset'i (pixel ve Detailed/HD); 3D, uzun video ve fotoğraf editörü olmadığını belirtiyor. Web uygulaması, REST API, MCP; Claude, Codex, Cursor, OpenCode, Antigravity, ChatGPT eklentileri ve agent skill'leri. ([llms.txt](https://www.spritecook.ai/llms.txt), [skills](https://github.com/SpriteCook/skills))

### Üretim türleri

- Karakter, eşya, prop, ikon, portre, UI, tileset, seamless doku, sheet ve asset paketleri. Pixel 16–512 px (Pixel Engine Image ile tam 16–128). ([nasıl kullanılır](https://www.spritecook.ai/docs/how-to-use), [görsel ayarları](https://www.spritecook.ai/docs/image-settings))
- Modeller: Nano Banana 2.1, GPT 2.5 Flare/Sunburst, GPT Image 2, Pixel Engine Image; animasyonda Pixel Engine v1.1/v1.5 ve Frame Engine v1.1. ([site](https://www.spritecook.ai/), [API](https://www.spritecook.ai/api-docs))
- Tileset: top-down, platformer, izometrik, hex; 15/17 tile (47 blob'a genişleme), yükseklik, boyama testi. Platformer ve izometrik yalnız pixel. ([tileset](https://www.spritecook.ai/docs/tileset))
- UI Kit: 1–3 konsept → sheet → düzenlenebilir dilimleme → otomatik adlandırma → 9-slice → dışa aktarma; sonraki ekran aynı stili kullanır. ([UI Kit](https://www.spritecook.ai/docs/ui-kit))

### Stil ve proje bağlamı

- **Theme:** tüm üretimlere uygulanan kayıtlı dünya bağlamı. ([theme](https://www.spritecook.ai/docs/theme))
- Referans/stil referansı; model, boyut, palet, arka plan, kırpma ve referansları saklayan preset'ler (topluluk kütüphanesi; ücretsizde 1 özel). ([referans](https://www.spritecook.ai/docs/use-reference), [preset](https://www.spritecook.ai/docs/preset))
- Palet 2–64 renk; Instructions / Force / Automatic modları; `.hex`, `.gpl`, `.pal`. ([renk](https://www.spritecook.ai/docs/color-options))

### Animasyon

- Karakter akışı: prompt/yükleme → düzeltme → animasyon → dışa aktarma. Yandan (idle, walk, run, jump, attack, hurt, death), top-down (4 yön, jump yok), izometrik (ön/arka) ve özel hareketler. ([karakter](https://www.spritecook.ai/docs/guide-create-character))
- Görselden animasyon: pixel ≤256 px (v1.5'te 320), detailed 256–2048; 2–24 kare aralığı motora göre değişir. ([animasyon](https://www.spritecook.ai/docs/guide-animate-sprite))
- Kare animasyonu: 3–20 kare, ≤8 anahtar kare referansı, kare başına prompt, sıralama, seçili kareyi yeniden üretme. ([kare animasyonu](https://www.spritecook.ai/docs/guide-frame-animation), [frame editor](https://www.spritecook.ai/docs/guide-frame-editor))
- Kenar payı, güvenli alan, hizalama, ayna, onion skin; animasyonu yeniden üretmeden reskin. ([kadraj/hizalama](https://www.spritecook.ai/docs/guide-framing-alignment), [MCP deposu](https://github.com/SpriteCook/spritecook-mcp))

### Düzenleme ve son işlem

- AI düzenleme ve agent'lı düzenleme (ücretli). ([edit](https://www.spritecook.ai/docs/edit-image))
- Ücretsiz manuel Pixel Editor (yalnız masaüstü): katman, timeline, onion skin, RotSprite, temizleme, outline onarımı, renk azaltma/değiştirme, seçimi AI ile yeni katmana düzenleme; PNG/GIF/WebP/APNG/sheet/Aseprite açma. ([pixel editor](https://www.spritecook.ai/docs/pixel-editor))
- Arka plan silme None/Basic/Pro (Photoroom, kare başına ek kredi); döndürme sheet'i (8–64), otomatik dilimleme ve ücretsiz araçlar. ([görsel ayarları](https://www.spritecook.ai/docs/image-settings), [MCP kartı](https://api.spritecook.ai/.well-known/mcp/server-card.json))

### Organizasyon ve geçmiş

- My Assets, projeler (Free 1, Starter 10, Adventurer+ sınırsız), koleksiyonlar; asset'ten ayarları kullanma, referans yapma, düzenleme, animasyonlama. Ücretsiz üretimler herkese açık galeride, ücretli planda özel. ([kayıtlı asset'ler](https://www.spritecook.ai/docs/saved-assets), [fiyat](https://www.spritecook.ai/pricing))
- **Duyurulmuş, henüz yürürlükte değil (14 Aralık 2026'dan itibaren):** Free için 10 kayıtlı asset, plana göre arka plan geri alma geçmişi (7/30/90 gün/süresiz), silinen dosyaların 30 günde temizlenmesi, API arka plan sonuçlarının 24 saat tutulması. ([Kasım güncellemesi](https://www.spritecook.ai/blog/spritecook-november-2026-update))

### Dışa aktarma, entegrasyon ve MCP

- WebP, GIF, sheet, PNG kareleri, Aseprite, 1–8x PNG. Tileset PNG tüm planlarda; ücretli planda Godot `.tres`, Tiled `.tsx`, Unity paketi (izometrik Godot yalnız atlas). Ücretli motor paketleri: Godot sahneleri, Unity controller, Phaser başlangıcı, Roblox demo. ([pixel editor](https://www.spritecook.ai/docs/pixel-editor), [tileset](https://www.spritecook.ai/docs/tileset), [fiyat](https://www.spritecook.ai/pricing))
- MCP: OAuth veya API anahtarı; `npx spritecook-mcp setup`; üretim, UI kit, animasyon, reskin, projeler/koleksiyonlar, asset metadata ve bakiye araçları. API anahtarı kapsamları `generate`, `read_assets`, `read_credits`. ([MCP deposu](https://github.com/SpriteCook/spritecook-mcp), [MCP kartı](https://api.spritecook.ai/.well-known/mcp/server-card.json), [OpenAPI](https://www.spritecook.ai/openapi.json))

### AI erişimi ve fiyat modeli

| Plan | Aylık | Kredi | Not |
| --- | --- | --- | --- |
| Free | $0 | 40 / 30 gün | Devretmez, 1 eşzamanlı iş |
| Starter | $12 ($115/yıl) | 1.000 | 4 eşzamanlı + kuyruk |
| Adventurer | $30 ($288/yıl) | 3.000 | 2K/4K |
| Archmage | $100 ($960/yıl) | 12.000 | Erken erişim |

- KDV hariç; ücretli krediler en çok 1 ay devreder; ek krediler süresiz. Görsel 8–12, animasyon 20–26 kredi; 2K 1,5x, 4K 2,5x. API/MCP ve ticari kullanım tüm planlarda. Eski abonelerde eski fiyatlar korunuyor. ([fiyat](https://www.spritecook.ai/pricing))

### Ayırt edici özellikler

- Theme + preset + palet katmanlı bağlam, kare bazlı kontrollü animasyon, UI ekranlarını üretimden motor paketine taşıyan akış, birden çok agent için hazır eklenti/skill.

### Belgelenmiş boşluklar ve belirsiz detaylar

- FAQ cevapları metin olarak alınamadı. ([FAQ](https://www.spritecook.ai/docs/faq))
- Ekip planları yalnız değerlendiriliyor. Aralık 2026 saklama kuralları duyurudur, erişim günündeki davranış değildir. ([Kasım güncellemesi](https://www.spritecook.ai/blog/spritecook-november-2026-update))

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — İşlevlerin API'deki ayrımı:** OpenAPI şemasında genel üretimden ayrı karakter taban üretimi, karakter animasyon run nesnesi ve perspective/animation/source-view/maliyet kataloğu mevcut. Run, kaynak asset, preset kimlikleri, sonuç asset kimlikleri, rezerve kredi, hata ve durum içeriyor; custom animasyonlarda etiket, hareket metni, kaynak yön ve kare sayısı var. [OpenAPI](https://www.spritecook.ai/openapi.json)
- **T — Post-process ve içe aktarma:** Dış görüntüyü sahip olunan asset'e dönüştüren import, saydam bileşenleri tespit edip ayrı özel asset olarak saklayan auto-slice ve korunmuş kaynak üzerinden sağlayıcı çağrısı/kredi harcaması olmadan kenar eşiğini değiştiren alpha-cutoff uçları var. Bu sonuncusu yeniden üretim ile deterministik son işlemi ayrıştırıyor. [OpenAPI](https://www.spritecook.ai/openapi.json)
- **T — Ayar sözleşmesi:** Üretimde outline_repair, smart_crop_mode, project_id, theme, style_asset_ids, reference_asset_id ve edit_asset_id ayrı alanlar; tileset'te edge, elevation, look, kuvvetli palet ve otomatik renk sayısı ayrı alanlar. Tileset seçenek kataloğu hesaplanmış çıktı boyutlarını sunuyor. [OpenAPI](https://www.spritecook.ai/openapi.json)
- **T — İş yönetimi:** Uzun işlerde poll URL, progress, service_notice ve free_work alanları; kuyruğa alınmış veya çalışmakta olan iş için cancel ucu. Senkron kolaylık uçları 90 saniyeye kadar bekler. Üretim kataloğunda modele göre maliyet ve varsayılan model keşfi. REST şemasında UI kit/preset yönetimi görünmediğinden MCP ve web yeteneklerini REST'e aynen taşımamak gerekir. [OpenAPI](https://www.spritecook.ai/openapi.json)
- **Bilinmeyen:** API iptalinin hangi aşamada kredi iadesi yaptığı, free_work alanının tam koşulu, hesap içi Theme öncelikleri ve UI kit akışı çalıştırılmadı. 14 Aralık saklama değişikliği henüz yürürlükte değil.

### Erişim boşluklarının yeniden incelenmesi

- **P/T — 14 Aralık 2026 geçişi:** [Saklama kılavuzu](https://www.spritecook.ai/docs/saved-assets) ve [Kasım güncellemesi](https://www.spritecook.ai/blog/spritecook-november-2026-update): Free 10 kayıt; yüklemeler dahil, paket/UI kit birer kayıt. Fazlası otomatik silinmez; indirme/açma mümkün fakat 10 ve üzerindeyken üretme, animasyon ve yükleme kredi harcanmadan engellenir. Sadece ek kredi alanlar da Free limitine tabi. İptal edenler ödenmiş dönem sonuna kadar sınırsız saklar. 7/30/90 gün/süresiz geçmiş yalnız arka plan silinen asset'in orijinal kopyası ve kenar temizliği için; tüm edit/version geçmişi değildir. Eski asset'lerde sayaç 14 Aralık'ta başlar. Silinen dosyanın 30 gün sonra depodan kaldırılması ve API arka plan sonucunun 24 saatlik saklanması da belgelenir; ayrı yürürlük günü verilmediğinden geçiş etkileri test edilmedi.
- **T — İş iptali:** [OpenAPI](https://www.spritecook.ai/openapi.json) cancel yanıtı kabul (ok), anında durma (cancelled) ve çalışan işin kısa süre içinde durması (cancellation_pending) ayrımını yapıyor. İptal talebinin kabulü bitiş garantisi değil. Hangi aşamada oluşan bedelin iade edileceği açıklanmıyor.
- **T — Abonelik iptali:** Kasım güncellemesi eski fiyat/kredi hakkının kesintisiz abonelik sürdükçe korunacağını; iptal sonrası yeniden abone olmaya veya plan değiştirmeye yeni fiyat uygulanacağını ifade ediyor. [Koşullar](https://www.spritecook.ai/terms) yasal/ödeme sağlayıcısı istisnaları hariç ücretlerin iade edilmediğini belirtiyor. İptal sonrasında kullanılmamış abonelik kredilerinin kesin hesabı ve iş iptali iadesi ayrı açık sorular. [FAQ](https://www.spritecook.ai/docs/faq) cevaplar arama metninde hâlâ görünmüyor.

---

## 4. Sprixen

### Konumlandırma ve platform

- Bağımsız geliştiriciler için stil tutarlı **2D + 3D** asset platformu; web, REST, MCP. ([site](https://sprixen.com/), [özellikler](https://sprixen.com/features), [koşullar](https://sprixen.com/terms))

### Üretim türleri

- Sprite (API'de 1–3 varyant), ≤8 öğelik paket, poz; tek çağrıda karakter hareket seti (varsayılan 66 kredi; ZIP + `moveset.json`). ([llms-full](https://sprixen.com/llms-full.txt), [skill](https://sprixen.com/skills/sprixen/SKILL.md))
- İzometrik/top-down/yan tile, harita oluşturucu (küresel gezegen, yükselti, yürüme modu), 4–5 katmanlı parallax, VFX (43 aile; WebM/PNG/ZIP), müzik (FLAC, BPM/ton). ([doküman](https://sprixen.com/docs), [llms-full](https://sprixen.com/llms-full.txt))
- 3D: ~6.900 CC0 model kütüphanesi ve uyarlama, GLB üretimi, otomatik rig + animasyon, kitler; Character Studio (rig'li 3D → 76 animasyon, 8 yönlü sheet). ([özellikler](https://sprixen.com/features), [llms-full](https://sprixen.com/llms-full.txt))
- AI Game Builder (Phaser, şablon, sürüm geri yükleme, yayın) ve Sprixen Live (skor tablosu, kayıt, lobi, başarım, envanter, analitik). Sprix AI sohbeti. ([özellikler](https://sprixen.com/features))
- Pazarlama: "en gelişmiş", "başka araçta yok" ifadeleri. ([site](https://sprixen.com/))

### Stil ve proje bağlamı

- Proje stil kilidi: art style, çözünürlük, palet, bakış açısı, pixel-perfect, referans görsel; palet zorlaması iddia ediliyor. ([doküman](https://sprixen.com/docs), [llms-full](https://sprixen.com/llms-full.txt))
- Project Style kılavuzu: 16 renk, texel yoğunluğu, filtre, oranlar, ışık, 6 malzeme; ön izleme panoları ve iyileştirme. ([llms-full](https://sprixen.com/llms-full.txt))

### Animasyon

- idle/walk/run/attack/jump/death/hurt/özel; 5 gövde arketipi, 8 yön, silah/kalkan seçenekleri; 2–12 kare, 4–60 fps. ([llms-full](https://sprixen.com/llms-full.txt))
- Standard ve Premium (Veo ile görselden videoya, sabit kamera; ~30 dk). Orijinali bozmayan stabilize/tighten işlemleri ve sürüm saklama; GIF yalnız önizleme niteliğinde. ([llms-full](https://sprixen.com/llms-full.txt))

### Düzenleme ve son işlem

- Yerleşik pixel editör (araç ayrıntıları belgelenmemiş); ücretsiz dilimleyici, 1–16x boyutlandırma, palet çıkarıcı. Arka plan silme U2-Net. ([özellikler](https://sprixen.com/features), [araçlar](https://sprixen.com/tools))

### Organizasyon ve geçmiş

- Sınırsız proje, sprite ve üretim listesi, animasyon sürümleri, galeri; FAQ'ya göre içerik özel ve eğitimde kullanılmıyor. ([site](https://sprixen.com/), [doküman](https://sprixen.com/docs))

### Dışa aktarma, entegrasyon ve MCP

- PNG sheet, kare ZIP, GIF. Ücretsiz Character Package: tekdüze hücre, alt-orta pivot, atlas, TexturePacker ve Aseprite JSON, manifest; Godot, Phaser, Unity, GameMaker, RPG Maker MZ ve genel hedefler. Webhook, Godot eklentisi, Phaser başlangıcı. ([llms-full](https://sprixen.com/llms-full.txt), [özellikler](https://sprixen.com/features))
- MCP `https://api.sprixen.com/v1/mcp` (OAuth veya `spx_live_` anahtarı): 58 kısayol + 3 genel araç (120+ işlem), 120/dk; REST 60/dk ve 5 eşzamanlı; SKILL.md, AGENTS.md, Cursor kuralı. ([MCP](https://sprixen.com/docs/mcp), [skill](https://sprixen.com/skills/sprixen/SKILL.md))

### AI erişimi ve fiyat modeli

- Tek plan $10/ay, 200 kredi; 200 kredilik ek paket $10; 6 ücretsiz kredi. Sprite 2, standart animasyon 4, premium 8 kredi. FAQ görsel modeli olarak `gemini-3.1-flash-image-preview` veriyor. ([site](https://sprixen.com/), [llms-full](https://sprixen.com/llms-full.txt))
- Koşullar (27 Mart 2026): kullanıcı sahipliği/süresiz lisans, asset paketi olarak tek başına yeniden satış yok, kısmi iade yok. ([koşullar](https://sprixen.com/terms))

### Ayırt edici özellikler

- 2D, 3D, VFX, ses, harita, oyun oluşturma ve oyun içi canlı servisleri birleştirmesi; proje stil kılavuzu ve motora hazır karakter paketi.

### Belgelenmiş boşluklar ve belirsiz detaylar

- **Yol haritası** ("Up Next"; yazılı tarihler geçmiş, güncel durum doğrulanamadı): PIX/Boleto ödeme (Nisan 2026), gelişmiş sprite sheet editörü: timeline ve onion skin (Mayıs 2026), özel stil eğitimi (2026 2. çeyrek). ([özellikler](https://sprixen.com/features))
- Çelişkiler: "200 üretim" / 200 kredi; "6" / "5 ücretsiz kredi"; 4 / 3 varyant; çözünürlük 8–256 / 16–512; parallax toplam 5 kredi / katman başı 1; premium 96 kare / `frameCount` 2–12; yalnız Google / Google veya e-posta girişi; harita dışa aktarma biçim listesi sayfalar arasında farklı. ([site](https://sprixen.com/), [doküman](https://sprixen.com/docs), [llms-full](https://sprixen.com/llms-full.txt), [koşullar](https://sprixen.com/terms))

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — Stil seçimi yaşam döngüsü:** Bir projede en çok iki etkin önizleme batch'i; 1–4 aday, her biri bir kredi, en fazla üç referans. Adayın özeti/paleti ve parentPreviewId ile revizyon ilişkisi saklanıyor, son 24 aday sorgulanabiliyor. Üretilemeyen aday bedeli iade. Seçilen adayın style bible'ı tekrar kullanılıyor; yalnız tariften nihai stil istenirse tek pano 6 kredilik bedelin içinde. Kimlik bazlı tekrar koruması belgelenmiş. [Tam makine dokümanı](https://sprixen.com/llms-full.txt)
- **T — Animasyon ayrıntısı ve düzeltme:** Standart temel 2–12 kare fakat smoothFrames ile 16 (+2 kredi) veya 24 (+3 kredi); Premium 96 kareye kadar. normalizeSize varsayılan açık, idlePreset nefes/canlı/bakınma/eşya. Üretim sonrası stabilize/tight/aggressive seçenekleri. [Tam makine dokümanı](https://sprixen.com/llms-full.txt)
- **T — Sprite/moveset:** Sprite üretim isteği zincirli animasyon, tabansız paket ve arka plan silmeyi atlama alanları taşıyor; aday seçimi ayrı işlem. Moveset dry-run ve maxCredits destekli; kombolar guard pozundan başlıyor, yaşam döngüsü sadece bir sheet değil adlandırılmış pozlar ve hareketler. [Tam makine dokümanı](https://sprixen.com/llms-full.txt)
- **T — Harita/efekt/3D:** Harita 1–64 hücrelik eksenler, katmanlı okuma, PATCH ve AI düzenleme. VFX'te 1 kredi/öğe ile projeye özel bitmap element paketi sonraki efektlerde yeniden kullanılabilir; Godot 3D billboard sahnesi de dışa aktarılır. Hazır 3D kit ücretsiz planlanıp toplam kredi tavanıyla oluşturulabilir; hazır model uyarlaması gerçek boy ve yer pivotu taşır. [Tam makine dokümanı](https://sprixen.com/llms-full.txt)
- **T/Bilinmeyen:** Tam doküman tarayıcı aracıyla erişilemedi fakat kamuya açık metin URL'sinden doğrudan okunabildi. Webhook bitiş/başarısızlık bildiriminde 10 sn içinde 2xx bekliyor; teslimat tekrarları, imza doğrulama ve sıralama mekanizması bu kaynakta açıklanmıyor. Hesap içi style lock kalitesi, premium çıktı süresi, gerçek 3D rig kapsamı doğrulanmadı.

### Erişim boşluklarının yeniden incelenmesi

- **P — Yol haritası:** [Features & Roadmap](https://sprixen.com/features) PIX/Boleto (Nisan), timeline/onion skin/direct manipulation (Mayıs) ve özel AI stil eğitimi (Q2) hâlâ gelecek/geliştirme olarak etiketlenmiş. Geçmiş hedef tarihi teslim kanıtı değildir. [Tam dokümandaki](https://sprixen.com/llms-full.txt) proje stil rehberi/önizleme çalışması özel model eğitimiyle eşit değil. Bu üç başlığın yayınlandığına dair açık resmî teknik kanıt bulunmadı.

---

## 5. Retro Diffusion

### Konumlandırma ve platform

- Astropulse LLC'nin pixel art üretim ürünü: web (mobil dahil), API, MCP ve ayrı Aseprite eklentisi; modeller Replicate/Poe üzerinde de sunuluyor. ([daha fazla bilgi](https://retrodiffusion.ai/learn-more), [llms.txt](https://retrodiffusion.ai/llms.txt))

### Üretim türleri

- Modeller (görsel başı): RD Lite $0,05 (12–512, 1 referans), RD Core $0,10 (9 referans), RD Pro $0,18 (12–256, Edit/Pixelate), RD Mini $0,03’ten başlayan fiyat (işe göre değişir); yalnız API/MCP'de RD Plus ve RD Fast. ([fiyat](https://retrodiffusion.ai/pricing), [API rehberi](https://retrodiffusion.ai/app/guide/api))
- Stil kataloğu: izometrik, top-down, platformer, zindan haritası, hex, oyun asset'i, item sheet, turnaround, doku, UI, FPS silahı, tipografi, portre, skill ikonu, 1-bit, suluboya vb. ([rehber](https://retrodiffusion.ai/app/guide))
- Tileset: Wang, iki dokulu gelişmiş set, tek tile, varyasyon, tile/sahne nesneleri. ([API örnekleri](https://github.com/Retro-Diffusion/api-examples))
- Low-Poly 3D (Detailed/Blocky/Lite, 16³–256³): üretme, revizyon, animasyon, rig, parçalara ayırma, yeniden renklendirme. ([rehber](https://retrodiffusion.ai/app/guide), [fiyat](https://retrodiffusion.ai/pricing))
- Generation Assistant: fiyatlı plan çıkarıp onayla çalıştırır. RD Flow 64: kendi 64×64 modeli, hesapsız demo ve açık çıkarım kodu. ([rehber](https://retrodiffusion.ai/app/guide), [RD Flow](https://retrodiffusion.ai/rd-flow))

### Stil ve proje bağlamı

- ≤9 referans, girdi görseli + değişim kaydırıcısı, palet görseli, seed, prompt genişletme, X/Y döşenebilirlik (Core/Pro'da yok), arka plan silme. ([rehber](https://retrodiffusion.ai/app/guide))
- **My Styles:** 1–4 referans, eğitim yok, prompt şablonu, zorlanan palet, özel/bağlantılı/herkese açık paylaşım, remix. Stüdyoya özel model Discord üzerinden. ([rehber](https://retrodiffusion.ai/app/guide))
- Proje kavramı incelenen kaynaklarda bulunamadı.

### Animasyon

- Hazır animasyon stilleri (dört açı yürüyüş, walk+idle, VFX, 8 yön döndürme, savaş vb.). ([API örnekleri](https://github.com/Retro-Diffusion/api-examples))
- Advanced Animations: 32–256 px başlangıç karesi; Walking, Idle, Jump, Crouch, Attack, Destroy, Subtle Motion, Custom, Rotate; 4–16 kare ve döngü. ([API rehberi](https://retrodiffusion.ai/app/guide/api))

### Düzenleme ve son işlem

- Görsel düzenleme, inpaint, outpaint, dikiş döşeme ($0,12); arka plan silme ve renk stil aktarımı ($0,01). ([fiyat](https://retrodiffusion.ai/pricing))
- Ücretsiz renk azaltma, palet dönüştürme, K-centroid; deneysel pixel düzeltme ve döndürme. Pixel Art Fixer tarayıcıda yerel çalışır, API sürümü ücretli. ([rehber](https://retrodiffusion.ai/app/guide), [Pixel Art Fixer](https://retrodiffusion.ai/tools/pixel-art-fixer))

### Organizasyon ve geçmiş

- Otomatik Gallery: prompt araması, klasör, toplu ZIP (büyütülmüş/yerel), toplu silme; geçmiş, pin, ayarları yeniden uygulama, ayar bağlantısı, API kodunu gösterme, kuyruk, Explore topluluğu. ([rehber](https://retrodiffusion.ai/app/guide))

### Dışa aktarma, entegrasyon ve MCP

- PNG, GIF, sheet, JSON; SpriteFusion dışa aktarımı. 3D için glb, bbmodel, obj, Minecraft paketi, atlas, turntable, MP4. ([rehber](https://retrodiffusion.ai/app/guide))
- Asenkron API v2; çıktılar 24 saat, imzalı URL 15 dk; ücretsiz maliyet sorgusu ve idempotent kimlik. ([API rehberi](https://retrodiffusion.ai/app/guide/api))
- MCP `https://mcp.retrodiffusion.ai/mcp` (33 araç) ve Claude Code eklentisi; MIT deposu doküman/manifest içerir. ([MCP deposu](https://github.com/Retro-Diffusion/retro-diffusion-mcp))

### AI erişimi ve fiyat modeli

- Ön ödemeli, süresiz bakiye: $0,50 başlangıç, en az $5 yükleme, $50+ için %10 bonus, otomatik yükleme, ekip faturalama. Animasyon çoğunlukla $0,07–0,25. Ticari kullanım serbest; ücretsiz kullanımla üretilen görseller herkese açık. ([fiyat](https://retrodiffusion.ai/pricing))
- Generation Assistant sohbeti ücretsiz (üretimsiz 20 mesajda duraklar); API'de mesaj başı $0,01. ([API rehberi](https://retrodiffusion.ai/app/guide/api))
- Aseprite eklentisi $65 (Lite $20): yerel/çevrimdışı, farklı modeller, animasyonsuz. ([itch.io](https://astropulse.itch.io/retrodiffusion))

### Ayırt edici özellikler

- Pixel art'a özel model ailesi, eğitimsiz paylaşılabilir stiller, aboneliksiz görsel başı fiyat, yerel eklenti seçeneği ve low-poly 3D.

### Belgelenmiş boşluklar ve belirsiz detaylar

- Fiyat sayfası abonelik olmadığını söylerken API dokümanı "plan usage" ve plana bağlı eşzamanlılıktan söz ediyor; plan ayrıntısı bulunamadı. ([fiyat](https://retrodiffusion.ai/pricing), [API rehberi](https://retrodiffusion.ai/app/guide/api))
- Stil sayısı "100+" / "84"; üst boyut 384² / 512²; My Styles web referansı 1–4 / API için tam 1 (yüzey farkı, aşağıda açıklanıyor); `llms.txt` Mini modelini içermiyor. ([llms.txt](https://retrodiffusion.ai/llms.txt), [rehber](https://retrodiffusion.ai/app/guide), [API örnekleri](https://github.com/Retro-Diffusion/api-examples))
- **Yol haritası:** Aseprite eklentisinin erken aşamadaki yerel pixel editörle değiştirilmesi planlanıyor. Assistant API için "beta" ifadesi var. ([itch.io](https://astropulse.itch.io/retrodiffusion), [API örnekleri](https://github.com/Retro-Diffusion/api-examples))

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — Model negatif prompt sınırı:** negative alanı mevcut fakat modeller dikkate almıyor; gerçek kontrolmüş gibi kataloglanmamalı. Eski hazır rd_animation stilleri API/MCP'ye özgü; web'den kaldırılmış, web Advanced Animations kullanıyor. Rotate gelişmiş animasyondan çok yüklenen sprite'ın 8 yönünü üretir. [API rehberi](https://retrodiffusion.ai/app/guide/api)
- **T — Stil sözleşmesi farkı çözüldü:** API ile stil yaratmak tam 1 RD Pro referansı gerektirirken web My Styles 4'e kadar kabul eder; bu doğrudan belgelenmiş yüzey farkıdır. Prompt şablonunda {prompt} yer tutucu şart; yoksa kullanıcının metni yoksayılır. İsteğe bağlı zorunlu genişlik/yükseklik beraber ve 64–256 aralığında. [API rehberi](https://retrodiffusion.ai/app/guide/api)
- **T — Plan çelişkisine ek kanıt:** API/MCP plan işlerinin eşzamanlı sınırı 2, web 5. Üçüncü plan işi bakiyeden ücretlenir; bakiye yoksa plan yuvası bekler. Önce plan hakkı sonra bakiye, ücretsiz günlük hak siteye özel. Yanıt hangi kaynaktan ücretlendiğini ve slot durumunu döndürür. Planların nereden alındığı ve fiyatları halen bilinmiyor. [API rehberi](https://retrodiffusion.ai/app/guide/api)
- **T — Düzenleme API sınırları:** async edit işinde custom_id tekrar koruması sağlıyor; sync işlemde yalnız ilişkilendirme alanı, bağlantı kopsa bile işlem sürüp ücretlenebilir. Renk azaltma/palet dönüşümü/K-centroid/pixel correction/döndürme API'de $0,001; pixel fixer standard $0,002, neural $0,005. Web'deki ücretsiz araçla API maliyeti ayrılmalı. [API rehberi](https://retrodiffusion.ai/app/guide/api)
- **Bilinmeyen:** Fiyat sayfası ile plan sözleşmesi çelişkisi, model kalitesi, özel stillerin gizlilik uygulaması ve hesap içi galeri test edilmedi.

### Erişim boşluklarının yeniden incelenmesi

- **Ç — Plan/faturalama:** [Fiyat sayfası](https://retrodiffusion.ai/pricing) aboneliği açıkça reddediyor; ekipler için aylık fatura mevcut fakat bu kullanım kotasına dayalı abonelik kanıtı değil. [API rehberi](https://retrodiffusion.ai/app/guide/api) plan kotasının API'de de geçerli olduğunu ayrı tanımlıyor. Yeni, eski veya özel hesap planı olup olmadığı ve tedarik yolu bilinmiyor; herkese açık tarifeye plan fiyatı eklenmemeli.
- **Ç — Güncel taban fiyat:** Fiyat sayfası RD Mini için 0,03 USD'den başlayan fiyat gösteriyor; 0,06 sabit olarak sunulmamalı. Başlangıç fiyatı ile somut iş bedeli ayrılmalı.

---

## 6. Sprite AI (sprite-ai.art)

### Konumlandırma ve platform

- Metinden pixel art oyun sprite'ı ve animasyon; web stüdyosu, REST API, MCP, ücretsiz Aseprite eklentisi ve tarayıcı araçları. ([site](https://www.sprite-ai.art/), [API girişi](https://www.sprite-ai.art/docs/introduction), [Aseprite](https://www.sprite-ai.art/aseprite))
- Pazarlama: "70K+ sprite", kullanıcı yorumları, "sektöre hazır" ifadeleri. ([site](https://www.sprite-ai.art/))

### Üretim türleri

- Karakter, yaratık, prop, silah, araç, tile, arka plan, UI, efekt; 32–400 px. Yön ve kamera açısı (front, side, top-down, 3/4, izometrik) parametreleri. Kullanıcı model seçmiyor. ([API](https://www.sprite-ai.art/docs/api-reference), [API girişi](https://www.sprite-ai.art/docs/introduction))
- Rotate (4 veya 8 yön; web sayfasında "Objects beta" ibaresi var; kapsamı belirsiz), Restyle (stil/poz/eşya/özel), Combine, normal map (OpenGL/DirectX). ([rotate](https://www.sprite-ai.art/studio/rotate), [Aseprite](https://www.sprite-ai.art/aseprite), [API](https://www.sprite-ai.art/docs/api-reference))
- **Sprite Agent:** tek prompttan ana sprite, yönler, animasyonlar, varyantlar ve normal map planı; adım bazlı fiyat, tavan limit, onay sonrası çalıştırma. ([Agent](https://www.sprite-ai.art/docs/sprite-agent))

### Stil ve proje bağlamı

- Üretimde referans yükleme/galeriden seçme; API'de `reference_asset_id` stil ipucu değil, konuyu ve açıyı koruyan başlangıç görselidir. ([generator](https://www.sprite-ai.art/studio/ai-generator), [API](https://www.sprite-ai.art/docs/api-reference))
- Metinden palet önerisi, kayıtlı palet (2–256 renk); sprite paleti hatırlar ve sonraki araçlar korur. Ücretsiz palette transfer aracı. ([API](https://www.sprite-ai.art/docs/api-reference), [araçlar](https://www.sprite-ai.art/tools))
- Restyle hazır temaları: fire, ice, gold, zombie, holy, cursed vb. ([API](https://www.sprite-ai.art/docs/api-reference))
- Proje, klasör veya proje genelinde stil incelenen kaynaklarda bulunamadı.

### Animasyon

- Idle, Walk, Jump, Run, Attack, Hurt, Death ve Custom; 4–16 çift kare (varsayılan 8); kaynak 32–256 px; ek renk sayısı ve kadraj payı/çapası. Yaklaşık 15 sn, hesap başına aynı anda bir animasyon. ([API](https://www.sprite-ai.art/docs/api-reference), [animasyon](https://www.sprite-ai.art/pixel-animation))
- Aseprite'ta sonuç süreleri ayarlı, etiketli gerçek karelere dönüşür. ([Aseprite](https://www.sprite-ai.art/aseprite))

### Düzenleme ve son işlem

- Touch up: yalnız seçili bölgeyi (yaklaşık ≤200×200) yeniden çizer; dışarısının bayt düzeyinde aynı kaldığı söyleniyor. ([API](https://www.sprite-ai.art/docs/api-reference))
- Arka plan silme: Standard (ücretsiz chroma key), Refined (1 token). ([API](https://www.sprite-ai.art/docs/api-reference))
- Ücretsiz pixel editör: 15 araç, ayna kalem, dither, seçim araçları, kare timeline, onion skin, GIF içe aktarma; canvas ≤512. ([pixel editör](https://www.sprite-ai.art/tools/pixel-editor))
- Ücretsiz araçlar: seamless tile, pivot editörü, büyütme/döndürme, keskinleştirme, outline, gölge, görsel→pixel art, GIF↔sheet, sheet kesme/yapma, PNG→SVG, palet araçları, pixel font vb. ([araçlar](https://www.sprite-ai.art/tools), [tile editör](https://www.sprite-ai.art/tools/tile-editor))

### Organizasyon ve geçmiş

- Sprite kimliği üzerinden zincirleme; içe aktarma (16–256 px), sayfalı üretim listesi, galeri. Özel sprite ücretli plan özelliği; herkese açık sprite'lar Gallery lisansına tabi. ([API](https://www.sprite-ai.art/docs/api-reference), [fiyat](https://www.sprite-ai.art/pricing), [koşullar](https://www.sprite-ai.art/terms))

### Dışa aktarma, entegrasyon ve MCP

- Şeffaf PNG, SVG, GIF, sheet, sheet + JSON atlas, kare ZIP; Unity, Godot, GameMaker, Unreal, Phaser, PixiJS kullanımı anlatılıyor. ([fiyat](https://www.sprite-ai.art/pricing), [animasyon](https://www.sprite-ai.art/pixel-animation))
- MCP `https://www.sprite-ai.art/api/mcp` (Bearer `sai_sk_`): 13 araç. ([MCP](https://www.sprite-ai.art/mcp))
- API'de idempotency anahtarı, iş iptali ve iade. Kimliği bilinen PNG anahtarsız indirilebilir. ([API](https://www.sprite-ai.art/docs/api-reference))

### AI erişimi ve fiyat modeli

- 15 ücretsiz üretim. Creator $8/ay (100 token), Studio $24 (400), Production $50 (900); yıllık seçenekte "2 aya kadar bedava". Paketler süresiz: $10/100, $18/200, $30/360, $60/760. ([fiyat](https://www.sprite-ai.art/pricing))
- Sprite 1, animasyon 14–20, restyle 2/9, combine 3/9, rotate 12, touch up 1, normal map kare başı 1 token. Plan tokenları devretmez. ([Agent](https://www.sprite-ai.art/docs/sprite-agent), [MCP](https://www.sprite-ai.art/mcp))
- Ticari lisans ücretli planlarda; abonelik bitse de sürer. Prompt ve yüklemeler ürünü iyileştirmek için kullanılabilir; hesap ayarından AI eğitiminden çıkılabilir (üçüncü taraf AI servisleri kendi koşullarına tabi). İlk ödeme için koşullu iade. ([koşullar](https://www.sprite-ai.art/terms), 29 Ekim 2026)

### Ayırt edici özellikler

- Onaylı ve fiyatlı paket planlayan Sprite Agent, yetenekleri dar tanımlanmış zincirlenebilir araçlar, Aseprite içi tam akış.

### Belgelenmiş boşluklar ve belirsiz detaylar

- Agent sayfası "REST ve MCP" derken MCP'nin 13 araçlık tablosunda agent, touch up ve palet araçları yok. ([Agent](https://www.sprite-ai.art/docs/sprite-agent), [MCP](https://www.sprite-ai.art/mcp))
- Animasyon sayfası serbest metin hareketin plan istediğini söylerken fiyat FAQ'sı token paketlerinde özel promptların çalıştığını söylüyor; plan/paket ayrımı belirsiz. ([animasyon](https://www.sprite-ai.art/pixel-animation), [fiyat](https://www.sprite-ai.art/pricing))
- Boyut sınırları araçtan araca değişiyor (üretim 32–400, içe aktarma 16–256, animasyon 32–256, touch up kaynağı ≤1024).
- Herkese açık galeri sprite'ları yalnız ticari olmayan kullanım için; ücretsiz üretimlerin görünürlüğü ve ticari hakkı ayrıca netleştirilmeli. Stüdyo sayfaları statik olarak çok az metin veriyor. ([galeri lisansı](https://www.sprite-ai.art/license))

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — Üretim ve işlem sınır keşfi:** asset_types API kataloğu her türü maliyet ve ölçüyle verir. item eski prop alias'ı, MCP'de bulunmuyor; yeni istemciler prop kullanmalı. limits çalışma zamanı sözleşmesi prompt sınırını (1500), kare basamaklarını ve ücretlerini listeler. [API](https://www.sprite-ai.art/docs/api-reference)
- **T — Gerçek tekrar koruması:** Ücretlenebilen POST isteklerinin 24 saatlik hesap düzeyinde tekrar koruması var; aynı anahtar ve aynı gövde önceki sonucu döndürür, çalışma sürerken 409 ve farklı gövdeyle 422. Hiç ücretlenmeyen başarısız iş anahtarı serbest bırakır. Böylece script yeniden denemesi yeni sprite olarak sayılmaz. [API](https://www.sprite-ai.art/docs/api-reference)
- **T — Asset zinciri:** Arka plan işlemi yeni sprite ID oluşturur ve sonraki animasyon/restyle girdisi olur; PNG ile beraber matteColor ve frameCount gelir. Hesap/bakiye yanıtları plan ayırımı, aylık tüketim, satın alınmış token ve yenileme tarihini ayırır. [API](https://www.sprite-ai.art/docs/api-reference)
- **Bilinmeyen:** Referans stil ile özne korumasının pratik etkisi, ücretli özel sprite davranışı, Agent ve MCP uyumsuzluğu ve ücretsiz ticari lisans belirsizliği çözülmedi. Stüdyo hesabı ve eklenti çalıştırılmadı.

### Erişim boşluklarının yeniden incelenmesi

- **T — Lisans ayrımı:** [29 Ekim koşulları](https://www.sprite-ai.art/terms) üretenin sahipliğini ve abonelikli üretimin ticari hakkının abonelik bitince devam etmesini açıklar; [22 Ekim galeri lisansı](https://www.sprite-ai.art/license) başkasının kamuya açık sprite'ına yalnız ticari olmayan kullanım izni verir ve kendi ürettiğin galeri sprite'ında koşulların geçerli olduğunu söyler. [Üretici SSS](https://www.sprite-ai.art/ai-pixel-art-generator) Free'yi deneme, ticari kullanımı ücretli plan olarak tarif ediyor. Dolayısıyla ücretsiz üretim veya tek seferlik token paketi için ticari lisansın açıkça garanti edildiği söylenemez; sahiplik ve ticari lisans aynı iddia değil. [Fiyat FAQ](https://www.sprite-ai.art/pricing) paketlerin özel animasyon prompt'u dahil tüm animasyonlara izin verdiğini, gizli sprite'ın abonelik gerektirdiğini belirtiyor. Geçmiş Free çıktısının sonradan abonelikle lisanslanması, paketle ticari kullanım ve Free varsayılan görünürlüğü açıkça çözülmedi.

---

## 7. SpriteForge (spriteforge.tech)

### Konumlandırma ve platform

- 8–64 px pixel art stüdyosu; bir LLM pikselleri nihai boyutta, paletten tek tek yerleştirir (difüzyon yok). Web stüdyosu, REST API, iki MCP bağlayıcısı ve Claude Code eklentileri. İşletmeci Slovakya'da bireysel geliştirici Ondrej Knizat. ([llms.txt](https://www.spriteforge.tech/llms.txt), [Claude](https://www.spriteforge.tech/claude), [koşullar](https://www.spriteforge.tech/terms.html))
- Pazarlama: "AI yapımı gibi görünmez" ve rakip karşılaştırmaları ürünün kendi testleridir. ([site](https://www.spriteforge.tech/), [karşılaştırma](https://www.spriteforge.tech/compare))

### Üretim türleri

- Tek sprite, ≤8 uyumlu sprite seti, AI düzenleme, animasyon, aşamalı üretim (siluet → detay → rötuş). ([API](https://www.spriteforge.tech/docs))
- Tileset: 16'lık Wang (+4 orta tile varyantı), eğimli 49'luk platformer seti, duvar/zemin/geçiş, 2–6 arazili harmanlanmış küçük harita. ([tileset](https://www.spriteforge.tech/tileset-generator), [API](https://www.spriteforge.tech/docs))
- Game kit: oyun tarifinden oynanabilir hazır şablon ve asset'ler; şimdilik yalnız yandan görünümlü platformer, 16×16. Paylaşım bağlantısı ve ZIP. ([kit](https://www.spriteforge.tech/kit))
- Agent akışı: oyundan asset listesi, toplam fiyat, onay, önce kahraman sonra uyumlu set. ([game kit](https://www.spriteforge.tech/game-kit))
- Kalite kademeleri Claude Haiku/Sonnet/Opus 5.5 ve Fable 5.2 ile efor düzeylerine karşılık geliyor. ([API](https://www.spriteforge.tech/docs), [kalite](https://www.spriteforge.tech/quality))

### Stil ve proje bağlamı

- Proje stili, açıklaması, paleti, ışığı ve outline'ı; sonraki üretimler izler. Palet kilidi, bakış açısı, simetri seçenekleri. ([Claude](https://www.spriteforge.tech/claude), [API](https://www.spriteforge.tech/docs))
- `style` (görünümü kopyala) ve `subject` (konuyu kopyala) referans rolleri; galeri klasörü doğrudan referans seti olabilir. ([API](https://www.spriteforge.tech/docs), [proje](https://www.spriteforge.tech/project))
- Editörde en az 3 temsil sprite'ı seçip mevcut sprite'ı proje stiline uyarlama. ([editör](https://www.spriteforge.tech/edit))

### Animasyon

- 1–8 hareket karesi; hareket planlayan ön geçiş, kare bazlı talimat, şiddet düzeyi, mevcut sprite'tan başlatma, döngü veya tek seferlik (API). ([API](https://www.spriteforge.tech/docs))
- Bir sprite birden çok adlandırılmış animasyon taşır; aktif olan galeriden değiştirilir. ([create](https://www.spriteforge.tech/create), [proje](https://www.spriteforge.tech/project))

### Düzenleme ve son işlem

- AI ile tam veya maskeli hücre düzenleme. ([API](https://www.spriteforge.tech/docs))
- Hesapsız pixel editör (≤64×64): katman, seçim, gölge aracı, simetri, outline, renk azaltma, onion skin, kare süresi, etiket, 3×3 tile ve yarım ofset önizleme. Ayrı Wang/platformer tileset editörü; taban dokuyu düzenleyince elle değiştirilmemiş tile'lar yeniden türetilir. ([pixel maker](https://www.spriteforge.tech/pixel-art-maker), [editör deposu](https://github.com/OndrejKnizat/spriteforge-editor))
- Ücretsiz araçlar: görsel→pixel art, normal map (renk yüksekliği ayarlı), "AI pixel art checker". ([dönüştürücü](https://www.spriteforge.tech/image-to-pixel-art), [normal map](https://www.spriteforge.tech/pixel-art-normal-map), [checker](https://www.spriteforge.tech/ai-pixel-art-checker))

### Organizasyon ve geçmiş

- Projeler, çoklu klasör üyeliği olan galeri, kütüphane sprite'ı düzenlenince önceki sürümün geçmişte kalması. Hesapsız çalışma tarayıcıda kalır; girişle cihazlar arası eşitlenir. ([proje](https://www.spriteforge.tech/project), [eklenti deposu](https://github.com/OndrejKnizat/spriteforge-claude-plugin), [pixel maker](https://www.spriteforge.tech/pixel-art-maker))
- Depolama toplam satın alıma göre sınırlı; hizmet içerik silme/reddetme hakkını saklı tutuyor. API iş listesi son 48 saatte en çok 30 iş. ([koşullar](https://www.spriteforge.tech/terms.html), [API](https://www.spriteforge.tech/docs))

### Dışa aktarma, entegrasyon ve MCP

- PNG (1x/8x), sheet, GIF, PNG dizisi, `.aseprite` (içe de alınır), ASCII grid; Unity dilim JSON'u ve Godot 4 SpriteFrames; tileset PNG sheet'leri. ([pixel maker](https://www.spriteforge.tech/pixel-art-maker), [site](https://www.spriteforge.tech/))
- MCP: `/mcp` (hesaplı üretim; silme, satın alma, hesap değiştirme yok) ve `/mcp/editor` (ücretsiz, hesapsız). Claude, ChatGPT, Cursor, Codex, Gemini vb. kurulum yönergeleri. ([bağlantı](https://www.spriteforge.tech/connect), [Claude](https://www.spriteforge.tech/claude))
- REST: hesap başına tek üretim kapsamlı anahtar, 60 üretim isteği/dk, 8 eşzamanlı; başka siteden tarayıcı çağrısı yok. ([API](https://www.spriteforge.tech/docs))

### AI erişimi ve fiyat modeli

- Aboneliksiz ön ödemeli kredi; $0,50 hoş geldin kredisi. Paketler $5, $20→$22, $50→$57,50; $100+ için %18 bonus. ([site](https://www.spriteforge.tech/), [API](https://www.spriteforge.tech/docs))
- Örnek sprite: Haiku 16 px 3¢, Sonnet 16 px 12¢, Sonnet 32 px 41¢, Opus 32 px 81¢; 64 px üst kademe yaklaşık $2. Set konu başına, animasyon kare başına çarpılır; referans ek ücretlidir. ([game kit](https://www.spriteforge.tech/game-kit), [API](https://www.spriteforge.tech/docs))
- Kullanıcı çıktının sahibi; ticari ve atıfsız kullanım. Teknik başarısızlık iade edilir, beğenilmeyen sonuç ve kullanıcının durdurduğu iş iade edilmez; kredi nakde dönmez (yasal haklar saklı). ([koşullar](https://www.spriteforge.tech/terms.html), 3 Kasım 2026)

### Ayırt edici özellikler

- Nihai grid'de LLM ile çizim, tek dolgu dokusundan deterministik tile türetme, çizim ilerlemesini canlı gösterme, hesapsız editör MCP'si, referans seti olarak klasör.

### Belgelenmiş boşluklar ve belirsiz detaylar

- Kendi karşılaştırmasına göre iskelet rig'i, 4/8 yön araçları ve Aseprite eklentisi yok. ([PixelLab karşılaştırması](https://www.spriteforge.tech/compare/pixellab))
- Pazarlama "Claude çizer" diyor; gizlilik metni istek ve referansların OpenRouter üzerinden, aralarında OpenAI ve Anthropic bulunan sağlayıcılara gittiğini yazıyor. OpenAI'nin hangi işlemde kullanıldığı belirtilmiyor. ([gizlilik](https://www.spriteforge.tech/privacy.html))
- 8–32 px en güçlü aralık; 64 px "geliştiriliyor", üstü hedef dışı. API `px` alanı 1–64 kabul ediyor. ([site](https://www.spriteforge.tech/), [API](https://www.spriteforge.tech/docs))
- `/terms`, `/privacy`, `/pricing` 404 döndü; koşul ve gizlilik `.html` adreslerinde.

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — Kısmi başarı muhasebesi:** Tam bedel kabul anında ayrılır. Single/edit/Wang tek çağrı başarısızsa tam iade; set ve animasyonda sonraki çağrı iki kereye kadar yeniden denenir, tamamlanan parçalar teslim edilip sadece onlar ücretlenir. Terrain/platformer/multiterrain yarım çıktısı kullanılamayacağı için tamamı iade. Phased işinde son başarılı aşama teslim edilir. [API](https://www.spriteforge.tech/docs)
- **T — Kare/ölçü maliyeti:** Fiyat kare eşdeğeri sqrt(genişlik×yükseklik) üzerinden ara değerle hesaplanır; Wang 16 çıktıya rağmen bir çizim çağrısı, terrain ×3, platformer ×2, phased geçiş başına. Animation base pose/önceki kare bağlamı ve director geçişi nedeniyle kare başına bağlam ek bedeli. Resmi örnek dört kare Sonnet 16 px 56¢. [API](https://www.spriteforge.tech/docs)
- **T — Ayrı etkileşim modeli:** REST üretim anahtarı asset kütüphanesini okuyamaz; API işi stüdyonun otomatik içe almasına girmez. Hesaplı OAuth MCP kütüphaneyi okuyabilir, yükleyebilir ve editörden kaydedebilir. quote_generation fiyat getirir; generation max_cents tavanı zorunlu, request_id tekrar koruması isteğe bağlı. Hesapsız MCP compact/full/tileset editör açar ve güncel piksel/PNG sonucunu geri okur. [API](https://www.spriteforge.tech/docs)
- **T — Kuyruk:** Hesap başına 8 eşzamanlı iş veya global sınır dolduğunda yeni iş reddedilmek yerine kuyruğa girer. İş sorgulama/teslim alma 180/dk ayrı kota. [API](https://www.spriteforge.tech/docs)
- **Bilinmeyen:** Canlı çizim, edit session ve katman birleşimi gerçek kullanımda test edilmedi; üretim kalitesi değerlendirilmedi. Sağlayıcıların işlem bazlı dağılımı belirsiz.

### Erişim boşluklarının yeniden incelenmesi

- Mevcut [koşullar](https://www.spriteforge.tech/terms.html), [gizlilik](https://www.spriteforge.tech/privacy.html) ve [API](https://www.spriteforge.tech/docs) üzerinden belgelenen işlem bazlı sağlayıcı dağılımı, canlı editör davranışı ve kalite boşluklarını kapatan yeni doğrulanmış kanıt yok; pazarlama ile gizlilik ayrımı korunmalı.

---

## 8. Ludo.ai

### Konumlandırma ve platform

- Oyun asset üretimi ve oyun planlama: web uygulaması, CLI, MCP, REST API, Unity eklentisi; ortak hesap ve kredi. ([llms.txt](https://ludo.ai/llms.txt), [geliştiriciler](https://ludo.ai/developers))
- Oynanabilir oyun veya prototip üretmediğini açıkça belirtiyor. ([FAQ](https://ludo.ai/docs/faq))

### Üretim türleri

- Image Generator: 9 mod, 21 asset türü, 32 stil (arka plan, parallax, ikon, UI, portre, kart, splash, doku, tile, logo, VFX vb.). ([görsel](https://ludo.ai/features/image-generator))
- Sprite Generator, Directional Sprites (**beta**), Tileset Generator, normal map. ([sprite](https://ludo.ai/features/sprite-generator), [yönlü](https://ludo.ai/features/directional-sprites), [tileset](https://ludo.ai/features/tileset-generator), [normal map](https://ludo.ai/tools/normal-map-generator))
- Tileset: Top-down / izometrik 2:1 / gerçek izometrik; 16'lık arazi veya çizgi seti (yol, nehir, çit, duvar), 5 outline, test haritası, tek cümleyle tüm seti düzenleme (eski set korunur). ([tileset](https://ludo.ai/features/tileset-generator))
- 3D (metin/görselden GLB, yeniden dokulama, rig ve animasyon), ses (SFX, ambiyans, müzik, remix, ses ve konuşma klonlama), 5–15 sn video. ([3D](https://ludo.ai/features/3d-generator), [ses](https://ludo.ai/features/audio-generator), [video](https://ludo.ai/features/video-generator))
- Planlama: Game Ideator, GDD editörü, Ask Ludo asistanı, motora göre Tutorial Generation. ([ideator](https://ludo.ai/features/game-ideator), [project](https://ludo.ai/features/project), [asistan](https://ludo.ai/features/assistant), [llms.txt](https://ludo.ai/llms.txt))

### Stil ve proje bağlamı

- 32 stil (5'i pixel art), perspektif ve en-boy oranı; Generate with Style, referanslardan üretim, Change Pose. Tutarlılık için tek bir "çapa görsel" kullanmayı öneriyor. ([stil rehberi](https://ludo.ai/docs/image-generator/consistent-style))
- Directional Sprites'ta 15 stil ve Copy Style From (stil, ayar, kamera yüksekliği aktarımı). ([yönlü](https://ludo.ai/features/directional-sprites))
- CLI `ludo init`: `.ludo.json` içinde çıktı klasörü, motor, stil görseli ve varsayılanlar; her üretim komutuyla `ludo-assets.json`'a kaydedilir ve yeniden yapılabilir. ([CLI](https://ludo.ai/developers/cli))
- Web'de GDD projesine bağlı stilin tüm üretimlere otomatik uygulandığı incelenen kaynaklarda doğrulanamadı.

### Animasyon

- Motion prompt, ilk/orta/son anahtar kare, referans videodan veya 600+ preset'ten hareket aktarımı, metinden yeniden kullanılabilir insansı hareket; bitmiş animasyonu yeni yöne çevirme ve metinle sheet düzenleme. ([sprite](https://ludo.ai/features/sprite-generator))
- ≤5 sn ve ≤64 kare; sprite 32–384 px veya tam çözünürlük. Fix Loop, Zoom Out, Improve Details; kare sayısı/boyut ayarı ücretsiz. Bazı modeller ses efekti de üretir. ([sprite](https://ludo.ai/features/sprite-generator))
- Directional Sprites: rig'li tek 3D modelden ≤8 yön, 5 kamera yüksekliği; silah/aksesuar kemiğe bağlanır; creature/nesne için yalnız sabit render olabilir. ([yönlü](https://ludo.ai/features/directional-sprites))

### Düzenleme ve son işlem

- Metinle ve maskeyle düzenleme/silme, arka plan silme, ≤4x büyütme (≤2048 px), seçilen pixel boyutu ve renk sayısıyla gerçek grid'e dönüştürme. ([görsel](https://ludo.ai/features/image-generator))
- Ücretsiz, hesapsız, çevrimdışı **Asset Toolbox** (MIT, 32 araç): dilimleme, döngü kontrolü, pivot/collider, palet değiştirme, Godot/Unity dosyaları, ses kırpma, eksik asset manifesti. Tarayıcıda ücretsiz sheet paketleyici. ([toolbox](https://ludo.ai/developers/toolbox), [paketleyici](https://ludo.ai/tools/sprite-sheet-generator))

### Organizasyon ve geçmiş

- Üretici bazlı geçmiş, favoriler, GDD projeleri (Indie'de 5 aktif), yerleştirilmemiş asset'ler için Asset Vault, doküman sürüm geçmişi ve geri yükleme, asistan sohbet geçmişi; Studio'da gerçek zamanlı iş birliği. ([project](https://ludo.ai/features/project), [asistan](https://ludo.ai/features/assistant), [fiyat](https://ludo.ai/pricing))
- API/MCP/CLI sonuçları web geçmişine düşer (filtreyle görünür) ve 7 gün tutulur; **Keep** ile kalıcı yapılır. ([API/MCP rehberi](https://ludo.ai/docs/api-mcp))

### Dışa aktarma, entegrasyon ve MCP

- PNG sheet, GIF, kareler, MP4, TexturePacker JSON, ortak ölçü ve zemin çizgili Animation Pack; Unity, Godot, GameMaker, RPG Maker, Phaser içe aktarma rehberi. ([dışa aktarma](https://ludo.ai/docs/sprite-generator/export-to-unity-godot-gamemaker))
- Tileset: atlas PNG, normal map, JSON, Godot 4 `.tres`, top-down için Tiled `.tsx`. 3D: rig ve klipli GLB. ([tileset](https://ludo.ai/features/tileset-generator), [3D](https://ludo.ai/features/3d-generator))
- CLI (`@ludoai/cli`; agent'lar için önerilen yol), MCP `https://mcp.ludo.ai/mcp` (API anahtarı başlığı), REST (asenkron iş), Unity 2020.2+ eklentisi. CLI/MCP ile onaylı kredi yükleme ve CLI'dan hesap açma. ([CLI](https://ludo.ai/developers/cli), [MCP](https://ludo.ai/developers/mcp), [Unity](https://ludo.ai/developers/unity), [MCP deposu](https://github.com/Ludo-AI/ludo-mcp))
- API/MCP **beta**: hesap başına 50 bekleyen/çalışan iş ve sorgu limitleri. ([API/MCP rehberi](https://ludo.ai/docs/api-mcp))

### AI erişimi ve fiyat modeli

| Plan | Aylık / yıllık ödemede aylık | Kredi | Not |
| --- | --- | --- | --- |
| Indie | $20* / $15 | 400/ay | 1 koltuk; API/MCP/CLI yok |
| Pro | $50 / $35 | 1.000/ay | Web'de görsel ve fikir üretimi sınırsız; API erişimi |
| Studio | $350 / $300 | 10.000/ay | 10 koltuk |
| Enterprise | Satışla | — | Özel |

\* Indie aylık fiyatı, yıllık fiyat ve "$60 tasarruf" bilgisinden hesaplandı. ([fiyat](https://ludo.ai/pricing), [geliştiriciler](https://ludo.ai/developers))

- Ücretsiz başlangıç, kart gerekmez; ücretsiz kullanımda sheet filigranı ve bazı indirme kısıtları. API/MCP/CLI/Unity yalnız Pro ve Studio'da ve her zaman kredi harcar. ([fiyat](https://ludo.ai/pricing), [dışa aktarma](https://ludo.ai/docs/sprite-generator/export-to-unity-godot-gamemaker))
- Örnek maliyet: görsel 0,5, tileset 1, 3D 4, müzik 3 kredi; sprite animasyonu 1,5–20 (modele ve süreye göre). Ek kredi 3–5¢. Kullanıcı üretilen içeriğin sahibi. ([hesap](https://ludo.ai/docs/account), [fiyat](https://ludo.ai/pricing), [FAQ](https://ludo.ai/docs/faq))

### Ayırt edici özellikler

- Fikir → GDD → 2D/3D/ses/video asset zinciri, 3D'den tutarlı yönlü sprite, geniş hareket kütüphanesi, agent odaklı CLI ve hesapsız yerel araçlar.

### Belgelenmiş boşluklar ve belirsiz detaylar

- İptalden sonra kalan krediler: hesap dokümanının bir bölümü dönem sonunda yanacağını, diğer bölümü ve fiyat sayfası 30 gün kullanılabileceğini söylüyor. ([hesap](https://ludo.ai/docs/account), [fiyat](https://ludo.ai/pricing))
- Filigran koşulu: özellik sayfası/FAQ "ücretsiz planda", dışa aktarma rehberi "hiç ödeme yapmamış ve 30'dan az kredisi kalan hesaplarda" diyor. ([sprite](https://ludo.ai/features/sprite-generator), [dışa aktarma](https://ludo.ai/docs/sprite-generator/export-to-unity-godot-gamemaker))
- Model listesi anlatımları farklı (video turunda Hydra, Hydra plus, Forge, Forge Pixel; SSS'de Hydra, Griffin, Ignis, Ignis Pixel). ([sprite](https://ludo.ai/features/sprite-generator))
- Kullanım koşulları PDF'i ([bağlantı](https://ludo.ai/terms-of-service)) metin olarak incelenmedi; lisans ve veri ayrıntıları için okunmalı.

---

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **T — CLI teslim yaşam döngüsü:** Her iş bitene kadar beklenip çıktı diske yazılır; geçici sunucu linki silinse bile dosya kalır. WebP'ye ek PNG kopyası; destekleyen terminallerde inline görsel, diğerlerinde open seçeneği. Her sonuç iş maliyeti, kalan bakiye ve önerilen sonraki adımı gösteriyor. [CLI](https://ludo.ai/developers/cli)
- **T — Oturum:** CLI tarayıcıda kısa eşleştirme kodu ile kendi API anahtarını alır, web API Keys'te görülebilir ve logout ile iptal edilir; mevcut REST/MCP anahtarlarından bağımsızdır. CI için anahtar ortam değişkeni veya key-login. [CLI](https://ludo.ai/developers/cli)
- **T — Fiyat ve satın alma ayrımı:** CLI topup her işlemde açık insan ödeme onayı gerektirir, hesapta kayıtlı kartı otomatik çekmez (web auto-topup farklı). Hesap oluşturma yalnız API erişimli tek kullanıcılı planlarda ve ödeme tamamlandığında; Stripe checkout ödemesinden sonra e-posta doğrulama bağlantısı/kodu ile anahtar verilir. MCP'de teklif/checkout durumu araçları da belgelenmiş. [CLI](https://ludo.ai/developers/cli)
- **Bilinmeyen:** Üretim çıktıları, CLI kurulum paketi, Unity, web GDD ve motor dosyaları çalıştırılmadı; model adı ve filigran koşulları takip turunda kısmen netleşti. 4 Kasım tarihli şartlar PDF’i bu takip turunda okunabildi; aşağıda ayrıntılar var.

### Erişim boşluklarının yeniden incelenmesi

- **T — Model farkı çözüldü:** [Güncel Sprite Generator kılavuzu, Choosing a Model](https://ludo.ai/features/sprite-generator) Hydra varsayılan, Griffin detaylı/yüksek çözünürlük (10 kredi/animasyon, 5 sn'ye kadar), Ignis ve Ignis Pixel uzman seçenekleri. Hydra+ 2 Kasım'da, Forge/Forge Pixel 16 Kasım'da legacy grubuna taşınmış. 16 Kasım öncesi hesaplarda Forge ailesi 16 Aralık'a kadar kalır, sonra kaldırılır; eski çıktılar kütüphanede kalır. Yeni hesaplar legacy grubu görmez. Eski tanıtım modeli listesi güncel seçenek listesi değil. Gerçek hesapta sunucu tarafından belirlenen katalog denenmedi.
- **T/Ç — Filigran:** [Kasım tarihli motor ihracı rehberi](https://ludo.ai/docs/sprite-generator/export-to-unity-godot-gamemaker) hiç ödeme yapmamış VE 30 krediden az bakiyesi olan hesaplara sheet filigranı ve GIF/kare ZIP/JSON/video ihracı kısıtı tanımlıyor. Sheet, Animation Pack, ses ihracı kalıyor. Bir kez ödeme yapmış hesaplar temiz dosya alıyor. Genel [özellik sayfasının](https://ludo.ai/features/sprite-generator) Free ifadesinden daha ayrıntılı sözleşme; canlı hesap doğrulaması yok.
- **T — PDF koşulları okundu:** [Jet Play EULA, 4 Kasım 2026](https://ludo.ai/terms-of-service) §6.3–6.7 tüm planlarda (Free dahil) ticari kullanım ve yeniden dağıtım, abonelikten sonra da sahiplik; üçüncü taraf hakları ve çıktının benzersizliği garanti edilmez. Varsayılan özel; hizmet iyileştirme/model eğitimi ve sağlayıcı işlemesi için içerik kullanılabilir. §9.3–9.5 aktif/duraklatılmış abonelikte devir, sona erince kalan krediler (top-up dahil) 30 gün sonra silinir; hesap dokümanının dönem sonu yanma ifadesiyle çelişkide tarihli EULA daha açık. §12.2–12.5 ücretli plan sona erdikten 3 ay, hiç ödememiş hesap oluşturulduktan 3 ay sonra saklanan hesap içeriğinin silinmesi, öncesinde abone olunursa korunması; bu nedenle API/MCP'deki Keep özelliği süresiz hesap saklama garantisi değil. §6.3 ticari hak ile indirme filigranı ayrı konular.

- **MCP adresi doğrulandı:** [Resmî geliştirici kılavuzu](https://ludo.ai/developers/mcp) ve [API/MCP dokümanı](https://ludo.ai/docs/api-mcp) aynı HTTP uç noktasını ve Pro/Studio hesabından üretilen API anahtarı gereksinimini açıklıyor. Önceki GET 404 sonucu hizmetin olmadığı anlamına gelmiyor. İşlevsel erişim için geçerli plan anahtarı gerekir; kimlik doğrulamalı çağrı yapılmadı.
- **CLI farkı:** Güncel kılavuz dosya tabanlı aktarım nedeniyle kodlama ajanlarına CLI öneriyor; 32 çevrimdışı yardımcı araç anahtarsız çalışabiliyor. API/MCP üzerinden yapılan üretim ise kredi gerektiriyor. [API/MCP](https://ludo.ai/docs/api-mcp)

---

## 9. Scenario

**Konumlandırma:** Tarayıcı, REST API ve MCP üzerinden kullanılan çok modlu üretim platformu. Özellikle özel model eğitimi, stil tutarlılığı ve otomasyon. [Platform turu](https://learn.scenario.com/start/your-first-tour/article), [giriş](https://help.scenario.com/articles/3401611429-introduction-to-scenario).

### Üretim ve kontrol

- Metinden/görselden görsel üretimi; geniş model seçimi, model bazlı parametreler, poz ve stil referansları, birden çok referans, img2img.
- Karakter konsepti, dönüş çizelgesi, yüz ifadesi, kıyafet varyasyonu; item ve yetenek ikon seti; izometrik bina ve tile, oyun UI seti; 3D, video, ses, texture ve skybox.
- Özel stil, karakter ve konu modeli eğitme; modelleri birleştirme ve harici model yükleme; özel model ile üretim ve upscale.
- Gerçek zamanlı eskizden görsel üretimi (Live).
- [Oyun sanatı dersleri](https://learn.scenario.com/courses/game-art), [üretim akışları](https://help.scenario.com/articles/7094354401-building-workflows-in-scenario).

### Animasyon ve düzenleme

- Image-to-video, başlangıç/bitiş kareleri; model aracılığıyla hareket ve video düzenleme.
- Hazır sprite sheet ve sekiz yön uygulamaları; Retro Diffusion ile dört yön yürüyüş; daha karmaşık animasyonlar için video üretimi + kare kesme/palet/hizalama işlemleri. Örnek rehberde bazı son işlem adımları harici kodla yapılıyor; tümünün yerleşik editör olduğu varsayılmamalı.
- Prompt ile düzenleme, maske üzerinden retouch/inpaint, tuval genişletme, arka plan kaldırma, upscale/enhance, SVG dönüşümü, gerçek pixel grid'e çevirme, görüntüyü katmanlara ayırma.
- [Sprite ve animasyon rehberi](https://learn.scenario.com/playbooks/sprite-sheet-animation/article), [vektör/pixel/katman rehberi](https://learn.scenario.com/images/vectors-pixel-art-and-layers/article).

### Organizasyon, otomasyon ve entegrasyon

- Proje ve takım bazlı çalışma; Asset Hub'a otomatik kayıt; tür, tarih, etiket, model, koleksiyon ve metin araması; yükleme ve yeniden kullanım.
- Model Hub (platform/özel modeller), koleksiyonlar, oturum çıktıları.
- Düğüm tabanlı Workflows: üretim, düzenleme, upscale ve çoklu medya adımlarını bağlama, kaydetme, ekip içi paylaşma, JSON olarak taşıma; tekrarlanabilir girdi/çıktı akışları.
- Apps: karmaşık akışları tek göreve özel basit form ve sonuç önizlemesine dönüştürme. API üzerinden üretim, eğitim, düzenleme, asset yönetimi ve MCP; Unity eklentisi belgelenmiş.
- Kendi Creative Unit/kredi modeli; bulut SaaS, local-first masaüstü yazılım değil. [API](https://help.scenario.com/articles/1477377010-api-overview), [platform turu](https://learn.scenario.com/start/your-first-tour/article), [Unity](https://learn.scenario.com/integrations/game-engine-plugins), [hizmet tanımı](https://www.scenario.com/terms-and-conditions).

### Güncel plan, lisans ve entegrasyon ayrıntıları

- Resmî SSS ücretli Starter/Pro/Max başlangıç ücretlerini sırasıyla $15/$45/$75 aylık, ücretsiz planı günde 50 kredi olarak gösteriyor. Compute Unit (CU) devretmiyor; ek paketlerin ayrı son kullanma tarihi bulunuyor.
- Kuruluş başına eşzamanlı iş: Free/Starter 2, Pro 7; Max koltuk başına 10, Enterprise varsayılan 20. Eşzamanlılık sınırı, CU bakiyesinden ayrı bir nedendir.
- Ücretli plan çıktıları ticari kullanıma açık; ücretsiz çıktı sonradan plana geçmekle geriye dönük lisanslanmıyor. BYOK yalnız Enterprise'da belirli üçüncü taraf modeller için ve işlem ücretiyle sunuluyor; kişisel Codex aboneliği eşdeğeri değil.
- 26 Kasım tarihli SSS Unity, Godot, Blender, Maya ve Photoshop için açık kaynak entegrasyonları listeliyor. Unreal için aynı düzeyde mevcut eklenti doğrulanmadı. Ürün sayfası ile kursun henüz yayımlanmamış ders etiketleri eklenti durumu hakkında tek başına güvenilir değil.
- [Resmî SSS](https://help.scenario.com/articles/1129045411-frequently-asked-questions-faq); [Unity deposu](https://github.com/scenario-labs/Scenario-Unity); [API referansı](https://docs.scenario.com/api).

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **Batch ve insan onayı:** Tekrarlı üretim yalnız çoklu çıktı sayısı değildir. Metni listeye dönüştürme, varlıkları gruplama, her liste öğesi için alt grafik çalıştırma, sıralı veya rastgele alt küme alma ve kullanıcı seçimi/onayı için akışı duraklatma destekleniyor. Böylece pahalı sonraki adımdan önce insan kalite kontrolü yer alabilir. [Batch/loop rehberi](https://learn.scenario.com/workflows/batches-loops-and-logic/article).
- **App sözleşmesi:** Workflow'un seçilen giriş ve çıkışları forma açılıyor; model, sabit prompt ve diğer ayarlar grafikte saklı kalıyor. Zorunlu/isteğe bağlı alan ve çıktı önizleme tanımı var. Proje ana ekranına bu uygulamalar yerleştirilebiliyor. [App yayınlama](https://learn.scenario.com/workflows/publish-a-workflow-as-an-app), [ekip dağıtımı](https://learn.scenario.com/teams/share-and-roll-out/article).
- **Ajan bağlamı:** Organizasyon talimatları, proje override'ları ve çalışırken öğrenilen hafıza ayrı kavramlar olarak belgelenmiş. Bu, mevcut proje bağlamı maddesini genişletiyor. [Ekip rehberi](https://learn.scenario.com/teams/share-and-roll-out/article).
- **Maliyet sözleşmesi:** Aynı workflow ID ile API/MCP çalıştırma, dosya girdisini asset ID olarak iletme, çalıştırmadan maliyet tahmini, iş durumunu takip etme ve insan onayına yanıt verme belgeleniyor. Maliyet üst iş kaydından değil alt işlerden toplanıyor. [API/MCP rehberi](https://learn.scenario.com/workflows/run-workflows-from-code-and-agents).
- **Bilinmeyen:** Hesap arkasındaki editör, gerçek kredi düşümü, custom model kalite farkı ve üretilmiş sprite'ın gerçek grid doğruluğu test edilmedi.

### Erişim boşluklarının yeniden incelenmesi

- [Güncel SSS](https://help.scenario.com/articles/1129045411-frequently-asked-questions-faq) Free plan verisinin 30 gün sonra silinmek üzere işaretlendiğini söylüyor. Bu süreyi sınırsız asset arşivi olarak değerlendirmemek gerekiyor.
- Aynı kaynak LoRA'nın model sayfasından dışa aktarılabildiğini, özel modellerin varsayılan olarak kuruluş içinde özel olduğunu ve yakın zamanda silinmiş model için destek üzerinden kurtarma ihtimali bulunduğunu belirtiyor. Gerçek model kurtarma ve çıktı kalitesi test edilmedi.

**GameArtCraft için incelenecek desen:** Asset kütüphanesi + üretim oturumu + tekrar kullanılabilir workflow + basitleştirilmiş araç formu; geniş kapsamın karmaşıklığını sınırlama. Model eğitimi yerine GPT Image referans bağlamıyla benzer ürün deneyimi araştırılabilir.

## 10. Layer AI

**Konumlandırma:** Oyun stüdyolarına yönelik ekip çalışma alanı, görsel üretim ve oyun sanatı araçları. Kullanıcının seçtiği iş için uygun model seçimi, tek arayüzde çeşitli sağlayıcılar. [Ürün](https://layer.ai/about), [çalışma alanı](https://help.layer.ai/articles/4568629999-your-layer-workspace).

### Üretim araçları

- Konsept, key art, karakter, sprite, ikon, arka plan; izometrik ve hex-grid tile/bina; PBR (renk, normal, roughness, height); skybox.
- Eskizden bitmiş sanat, gerçek zamanlı çizim/görsel, karakter dönüş çizelgesi, ifade varyasyonları, kıyafet değiştirme, mevsim/saat/hava durumu ortam varyantları.
- Metin veya görselden video; 3D dünya ve mesh; müzik, konuşma ve SFX; reklam için playable üretimi (PRD dışı komşu özellik).
- [Tüm araçlar](https://help.layer.ai/articles/2994776020-tools-in-layer).

### Düzenleme/animasyon

- Prompt edit, arka plan kaldırma, yeniden kadraj/outpaint, upscale, denoise, restorasyon, renklendirme, nesne segmentasyonu/silme, kamera açısı değiştirme.
- Görseli katmanlara ayırma; karakteri PSD/görselden Spine için rig ve hareketlere dönüştürme (ajan üzerinden); dikişsiz texture, normal/height/roughness/AO map.
- Video arka plan silme, kare interpolasyonu, hareket aktarımı, yeniden stillendirme, ışık değiştirme, lip sync ve ses ekleme; bunlar ayrı video araçları, manuel 2D kare timeline editörü doğrulanmadı.
- [Araç kataloğu](https://help.layer.ai/articles/2994776020-tools-in-layer).

### Second Brain ve asset organizasyonu

- Workspace → proje → session/board; tüm üretilmiş ve yüklenmiş assetler tek kütüphanede, başka alanlar aynı kayda işaret eder. Arama, filtre, favori, label; üretimde kullanılan prompt/model görüntülenebilir.
- Bir asset birden çok projeye bağlanabilir; proje değiştirilince kütüphane, session, referans ve workflow kapsamı değişir.
- Reference Sets: ayrı ayrı Art Style, Character, Object, Scene, Brand ve 3D Animation; görseller, açıklama, renk paleti, model ağırlıkları ve eğitim geçmişi. Setler promptta @ ile anılabilir, başka modellerde dosya/metin olarak uyarlanabilir. Model eğitimi şart değil; gerekiyorsa finetune sürümü, yeniden eğitim ve rollback.
- Skills: ev stili ve ikon kuralları gibi yazılı ajan talimatları; proje bağlamında yeniden kullanım. Tekrarlı üretim için kaydedilmiş workflow.
- Canlı paylaşılan board, asset üzerinde yorum, oy ve mention; rol/izin, proje kuralları.
- [Asset modeli](https://help.layer.ai/articles/6435183464-assets-in-layer), [Reference Sets](https://help.layer.ai/articles/2227626565-reference-sets), [projeler](https://help.layer.ai/articles/4319549713-organize-work-into-projects), [iş birliği](https://help.layer.ai/articles/9223223080-collaboration-in-layer).

### Dışa aktarım ve AI erişimi

- Tile set/atlas ve JSON çıktısı (Godot, Unity, Tiled); Photoshop, Premiere Pro, Figma, Chrome ve diğer entegrasyonlar; REST API ve MCP.
- Creative Unit modeliyle kullanım başına ücret, ayrı koltuk ücreti olmadığını belirtiyor. Kişisel ChatGPT/Codex hesabıyla üretim veya local-first depolama doğrulanmadı. [Ürün/ücret modeli](https://layer.ai/about), [araçlar](https://help.layer.ai/articles/2994776020-tools-in-layer).

### Görev odaklı araç seçimi ve ek düzenleme

- Araç formu yalnız seçilen görevi yapabilen modelleri listeler; varsayılan model göreve göre önerilir. Ajanlı araçlar ayrıca işaretlenir; tekrarlı çok adımlı görevlerde workflow kullanılabilir.
- Ek görsel işlemleri: kompozisyonu koruyarak stil değiştirme, ışığın yönünü/rengini ayarlama, UI veya ikonları SVG'ye dönüştürme, görseldeki yazıyı silme/değiştirme/çevirme. Inpaint seçili bölge dışını koruma amacıyla sunuluyor ancak piksel düzeyinde değişmezlik test edilmedi.
- Skybox çıktıları PNG, HDR, EXR ve cubemap seçenekleriyle belgelenmiş. Nesne silmede gölge ve yansımanın da temizlenmesi ajan aracına bağlı.
- [Güncel araç kataloğu](https://help.layer.ai/articles/2994776020-tools-in-layer).

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **Reference Set adaptasyonu:** İlk görsel setin tek referans alabilen modeller için temsili görseli; adlandırılmış palette renk rolleri saklanabiliyor, formdaki renk seçimi o koşu için seti geçersiz kılabiliyor. Setin kalıcı prompt metni otomatik eklenirken prompt şablonları bilinçli olarak eklenir. Brand setindeki logo/font otomatik görsel referansı değildir; ajan tarafından istenildiğinde kullanılır. Model türüyle uyumsuz set atlanabilir; kullanıcıya uyumluluk açıklaması sunulur. [Reference Sets](https://help.layer.ai/articles/2227626565-reference-sets).
- **Workflow parametresi olarak setler:** Aynı set listesi birden çok generator düğümüne bağlanabiliyor; örneğin aynı sahne her karakter için ayrı sonuç üretebilir. Ajan, API ve MCP aynı kütüphaneye başvurur. Eğitim olmadan çalışma ve model başına farklı finetune versiyonu ayrımı önemli. [Reference Sets](https://help.layer.ai/articles/2227626565-reference-sets).
- **Set oluşturma:** Yükleme, mevcut kütüphaneden seçme veya ajanla üretme; eğitim gerekirse maliyet onayı ve yeterli dosya sayısı kontrolü. [Set oluşturma](https://help.layer.ai/articles/9051928791-create-a-reference-set).
- **Sürüm farkı:** Legacy ve güncel uygulama aynı dosyaları/setleri/akışları paylaşır; yeni düğümler eski uygulamada görüntülenmeyebilir. Workflow'da referans benzerliği için ayrı ağırlık düğümü belgelenmiş. [Legacy eşlemesi](https://help.layer.ai/articles/9687572946-legacy-app-tools).
- **Bilinmeyen:** Setlerin gerçek üretim tutarlılığı, aynı setin farklı sağlayıcılardaki sonuçları ve rol bazlı izinlerin canlı davranışı test edilmedi.

### Erişim boşluklarının yeniden incelenmesi

- [19 Kasım CU rehberi](https://help.layer.ai/articles/5688880891-creative-units) iş başlangıcında tahmini maliyet ayrılması, çıktı tesliminde tahsilat, kısmi workflow iptalinde tamamlanmış adımların ücretlendirilmesi gibi ayrıntıları açıklıyor. Model çıktı vermeden başarısız/iptal olursa üretim ücreti yok; varsa ön kontrol maliyeti ayrı. Bir model çıktı verdikten sonra sonraki adımda hata olması iade anlamına gelmiyor.
- **Kredi çelişkisi:** Güncel CU rehberi ve [planlar](https://help.layer.ai/articles/4837944856-plans) abonelik bakiyesinin bir kısmının devrettiğini ve tek seferlik paketlerin süresiz olduğunu söylüyor. Eski [abonelik rehberi](https://help.layer.ai/en/articles/12037310-guide-to-layer-s-subscriptions-pricing) bunun tersini yazıyor. Yeni tarihli rehber daha güncel kanıt kabul edildi; canlı fatura uygulanışı test edilmedi.
- [Dışa aktarım rehberi](https://help.layer.ai/articles/6488399938-download-and-export-assets) toplu ZIP, isimlendirme şablonu, birden fazla görseli PSD katmanlarına birleştirme ve PSD katmanlarını ayrı görüntülere açma özelliklerini doğruluyor. Video → PNG kare dizisi veya Lottie ihracı var; Lottie raster karelerden oluşuyor, gerçek vektör animasyon değil. Normal indirme durumu değiştirmez, format dönüştüren ihracın varsayılan Published işareti teslim durumunu günceller.

**GameArtCraft için incelenecek desen:** Referans setini bağımsız, sürümlenebilir bir proje bilgisi olarak modellemek; aynı görselin birden çok bağlamda bağlantıyla kullanılması; üretim aracı seçimini asset türüne göre yapmak.

## 11. Kitforge2D

**Konumlandırma:** Tek görsel veya metinden tutarlı oyun asset seti üreten tarayıcı tabanlı hizmet. [Resmi ürün ve SSS](https://kitforge2d.com/).

### Üretim ve stil

- Kaynak karakterden sekiz yönde görünüm; ön/yan görünüm, birinci şahıs elleri ve elde taşınan nesneler.
- Pixel art, cartoon, 3D anime, watercolor, flat, cyberpunk, dark fantasy sanat stilleri.
- Yürüyüş, koşu, saldırı, idle; yönlere göre hareket setleri.
- Patlama, büyü, yıldırım ve duman VFX; düğme, ikon, çerçeve, bar gibi UI grupları; dokuzlu set.
- Tekil arka plan, katmanlı arka plan, obje ayırma; zemin, arazi, duvar ve dekor tile; 47 hücreli autotile seti.
- SFX, seslendirme ve müzik (PRD dışı komşu özellik).

### Düzenleme ve çıktılar

- Hareket/efekt oynatma hızı, istenen kareleri seçme, kareyi ok tuşlarıyla konumlandırma; UI görseline blink/spin/shine/float dahil hareket seçenekleri.
- Arka planı katmanlara ayırma ve oluşan boşlukları doldurma; paralaks önizleme; tile ile boyama önizlemesi.
- Karakter/hareket/VFX/UI: PNG sheet ve hücre konumu, satır/sütun, kare sayısı ve boyutu içeren JSON. Arka plan PNG veya katman ZIP'i; tile grid/texture/47 hücreli set ve JSON; ses MP3/WAV.
- Aylık kredi sistemi; mevcut ChatGPT hesabı, yerel kütüphane, manuel katman/pixel editörü, proje notları veya MCP doğrulanmadı.

**Durum ayrımı:** Önceki incelemede birçok örnek `coming soon` etiketliydi; 28 Kasım yeniden kontrolünde ana sayfanın okunabilir İngilizce metninde bu etiketler görünmedi. Bu nedenle yukarıdaki kapsamın bir kısmı hâlâ tanıtım örneği olarak sınıflandırılmalıdır, çalışır ve kullanılabilir olduğu doğrulanmış özellikler değildir. SSS'de çıktı biçimleri ve üretim süreleri belirtiliyor; gerçek erişim/çıktılar test edilmedi.

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **Durum güncellemesi:** 28 Kasım'da erişilen resmi ana sayfanın İngilizce metninde önceki incelemede anılan coming soon işaretleri görünmüyor. Ancak statik ürün anlatımı hâlâ çalışan üretim kanıtı değildir; etkileşimli örneklerin tamamının canlı servis çıktısı olduğu çıkarılmamalı. [Ürün/SSS](https://kitforge2d.com/).
- **Daha net etkileşim kapsamı:** UI ikon animasyonu için 11 hareket türü duyuruluyor. Hareket kareleri için 4 veya 30 gibi serbest seçim örneği veriliyor; VFX karelerini ayrı ayrı ok tuşlarıyla hizalama ile sheet dışa aktarma aynı üretim sürecinin parçaları.
- **Aday ve kütüphane:** Statik sayfa metninde kişisel assetler, aday seçme, yeniden indirme, silme ve galeriye ekleme arayüz adları görülüyor. Bunlar giriş arkasındaki işlevlerin canlı doğrulaması değildir. Proje, asset soy ağacı, versiyon veya ekip çalışmasına dair kanıt yok.
- **Ödeme ve haklar:** SSS'ye göre aylık krediler devretmiyor, iptal sonrasında mevcut dönem sonuna kadar kullanılabiliyor; ticari kullanım için atıf veya gelir paylaşımı istenmediği belirtiliyor. Bunlar sağlayıcının açıklamaları, hukuki güvence yorumu değil. [Resmi SSS](https://kitforge2d.com/).
- **Bilinmeyen:** Fiyat katmanları statik okunabilir içerikte dolmadı; çıktı örneğinin gerçek JSON şeması, karakter yön tutarlılığı, sheet alpha kalitesi ve otomatik 47 tile geçişlerinin oyun içi doğruluğu test edilmedi.

### Erişim boşluklarının yeniden incelenmesi

- **Yeni birincil kaynaklar:** Korece [kullanım koşulları](https://kitforge2d.com/terms) ve [gizlilik politikası](https://kitforge2d.com/privacy), 1 Eylül 2026 yürürlük tarihli, okunabildi. Google hesabıyla giriş; başarısız üretimde kredi iadesi; kullanıcı çıktılarının ticari kullanımı; herkese açık galeriye eklenen içeriğin tanıtımda kullanılması ve sonuçların benzersizliğinin garanti edilmemesi belgeleniyor.
- **Altyapı:** Gizlilik politikası görüntü üretimini Google Cloud Vertex AI, hareket/ses/arka plan katman ayırmayı fal.ai, barındırma ve depolamayı Cloudflare, ödemeyi Polar olarak tanımlıyor. Bunlar sağlayıcı beyanı; kesin model adları açıklanmıyor.
- **Asset yaşam döngüsü:** Etkin hesaplarda çıktılar saklanıyor, bir yıl giriş yapılmazsa üretilmiş içerik siliniyor; hesap silme sırasında hesap verisi ve içerikler siliniyor. Ürün içinden çıktı silme de belgelenmiş.
- **Yeni kaynak çelişkisi:** Ana sayfa SSS'si bakiye bitişini kişisel fatura günü olarak açıklarken koşullar takvim ayı sonunu, ilk ödemede ise sonraki ay sonunu belirtiyor. Hangisinin uygulamada geçerli olduğu doğrulanmadı.
- **Erişim sonucu:** Ana sayfa ve Pricing bağlantısı yeniden açıldı; plan kartları okunabilir çıktı vermedi. Bir doğrudan HTTP istemcisi 403 döndürdü, arama aracındaki sayfa okunabildi. Plan ücretleri ve gerçek export örnekleri hâlâ doğrulanamadı.

**GameArtCraft için incelenecek desen:** Asset türlerine göre özelleşen basit araçlar; PNG + teknik JSON çıktısı; görseli üretmekten sonra kare seçme, hizalama, katman ayırma ve oyun önizlemesi.

## 12. Codex Asset Forge (UI Forge)

**Konumlandırma:** Yerel oyun asset görev planlama, üretim ve teslim stüdyosu. MIT; mevcut masaüstü paketleme Apple Silicon macOS, yerel web geliştirme arayüzü de var. [Resmi README, ekran görüntüleri ve teknik açıklamalar](https://github.com/Brycetlm/codex-asset-forge).

### Üretim ve proje bağlamı

- Guided Creator: doğal dilde brief'i bileşen, durum, boyut, şeffaflık, stil ve referanslardan oluşan üretim tanımına dönüştürüyor.
- AI Manifest Analysis: MD, TXT, JSON ve düz metin oyun tasarım belgelerinden ihtiyaç duyulan assetleri çıkarıyor; eksik üretim kriterlerini tamamlıyor.
- Manifest Tasks: sabit asset ID, prompt, miktar, boyut, dosya adı, hedef klasör, durum ve kabul kriterleri. Örneğin bir UI öğesinin normal/cooldown/disabled çıktıları ayrı tanımlanabilir.
- Style Studio: 12 hazır UI sanat stili; sohbetle özel stil DNA'sı geliştirme, doğrulama görseli üretme, yazılı tanım ve bir/iki görsel referansı kaydetme. Referans, yazılı stil tanımına ek olarak kullanılıyor.
- Batch Production: benzer assetler için 1/4/5/6'lı gruplar, paralellik seçimi, öğe bazında ilerleme, süre, hata ve tekrar deneme.

### Düzenleme, gözden geçirme ve organizasyon

- Tam boyut sonuç inceleme, çoklu çıktı, tekli/toplu kabul ve seçili çıktıların kaydı.
- Smart Split: düzensiz asset sheet'lerini algılama veya elle grid belirleme; kayıpsız bölgesel PNG kesme.
- Resource Center: Kenney, Game-icons, model klasörleri, isteğe bağlı ComfyUI arka ucu.
- Lokal workspace: görev durumu, stil projeleri, üretim logları, çıktı ve arşivlenen manifestler, referans görselleri ve içe aktarılan asset paketleri.
- Animasyon kare editörü, katmanlı manuel çizim, detaylı VFX/tileset düzenleme doğrulanmadı.

### Dışa aktarım ve AI erişimi

- JSON manifest, semantik asset indeksi, dosya yolları ve kullanım amacı başka oyun geliştirme ajanına iletiliyor; Godot/Unity/web bağlamı.
- Var olan yerel Codex CLI oturumu (kişisel ChatGPT hesabı veya tercih edilirse API anahtarı). Ürün ayrı kredi hesabı kullanmıyor; üretimler kullanıcının mevcut sağlayıcı limitine tabi.
- Bağımsız geçici Codex işleri; yapılandırılmış olaylardan ilerleme ve hata kaydı. Kaynakta ComfyUI alternatifinden bahsediliyor.

### Derinleştirme: alt özellikler ve doğrulama sınırları

Statik kaynak incelemesi: [b11759e7](https://github.com/Brycetlm/codex-asset-forge/tree/b11759e7edede1390728cc90871b64777651bd05).

- **Üretim tanımı tipli sözleşme:** Asset türü altı UI kategorisiyle sınırlı (button, panel, icon, HUD, inventory, dialog). Genre, use case, engine, states, elements, style/negative prompt, boyut, varyant ve şeffaflık bir GenerationSpec kaydında. Referansın yükleme/kütüphane kökeni, boyut ve MIME metadata'sı bulunabiliyor; manifest görev ID ve style-studio proje/sürüm ID ayrı ilişkiler. [types.ts](https://github.com/Brycetlm/codex-asset-forge/blob/b11759e7edede1390728cc90871b64777651bd05/src/types.ts).
- **Önemli ayrım: 9-slice ve atlas arayüzü gerçek hazır motor çıktısıyla eşdeğer değil.** 9-slice ekranı dört yüzde sınırını %8–42 aralığında seçtiriyor ve asset ID + sınır JSON'u indiriyor. Atlas ekranı seçim listesi/önizleme sunuyor; export kodu sabit 2048, padding 4 ve ID listesi yazıyor. Boyut seçiminin export'a bağlandığı veya gerçek paketlenmiş PNG/koordinat üretildiği görülmedi. [App.tsx, 5563–5704](https://github.com/Brycetlm/codex-asset-forge/blob/b11759e7edede1390728cc90871b64777651bd05/src/App.tsx#L5563).
- **Teslim metadata'sı:** Kabul edilen çıktı yanına .asset.json, manifestin accepted dizinine merkezi assets.json kataloğu yazılıyor. İçerik; runtime path, boyut, format, nine_patch, durumlar, content zones, prompt, stil, kaynak belge/iş/çıktı kimliği ve kabul zamanı. Katalog şeması ui-forge.asset-catalog/v1; aynı task ID yeniden kabul edilirse önceki katalog kaydı yenileniyor. Semantik açıklamanın kaynağı üretim tanımıdır; görsel içeriği doğrulayan bir AI incelemesi değildir. [server/index.mjs](https://github.com/Brycetlm/codex-asset-forge/blob/b11759e7edede1390728cc90871b64777651bd05/server/index.mjs#L970).
- **Bilinmeyen:** Kurulu Codex ile uçtan uca üretim, paket kurulumu, ComfyUI erişimi, gerçek onay sonuçlarının kalite kontrolü ve atlas/9-slice motor davranışı çalıştırılmadı.

**GameArtCraft için incelenecek desen:** Proje tasarım dokümanı → iş planı → aday üretim → onay → dosya/metadata teslimi. Second Brain bağlamından üretim görevlerinin türetilmesi, isimlendirme ve kabul kriterleri.

## 13. Spritewright

**Konumlandırma:** Yerel tarayıcı arayüzü ve lokal API ile çalışan, mevcut AI sağlayıcılarını kullanan sprite üretim stüdyosu. [Resmi README](https://github.com/krzysztofradomski/spritewright), [geliştiricinin duyurusu](https://www.reddit.com/r/aigamedev/comments/1wxeup2/local_bringyourownai_sprite_pipeline_with/).

### Üretim ve araçlar

- Brief yazma veya metin modeliyle genişletme, sağlayıcı seçme, her üretime ayrı iş kimliği, iptal/tekrar deneme ve hata logları.
- Şeffaf cutout, gerçek pixel grid dönüşümü; alpha sertleştirme, OKLab ile proje paletine eşleme, dağınık pikselleri kaldırma, kontur; grid boyutu, renk sayısı ve kontur proje ayarı.
- İlk pixelize edilen asset proje paletini belirliyor; sonraki assetler o palete uyarlanıyor.
- Animation Lab: sprite map'in kare grid'ini tespit etme, ayrı kareleri veya sheet karelerini sıralama, döngü önizleme ve hareket presetleri. ComfyUI kare yeniden stillendirme.
- Geliştirici otomatik animasyon kare tutarlılığını henüz yeterli bulmadığını belirtmiş; başarılı animasyon kalitesi varsayılmamalı.

### Yönetim ve çıktı

- Her oyun yerel `games/<game>/assets/` klasöründe; mevcut art klasörü bağlanabiliyor.
- Yeni üretim `candidates/`, insan onayı sonrasında `approved/`. JSON metadata: prompt, sağlayıcı, sürüm, üretim soy ağacı, alpha kapsamı, crop, checksum. Silinen proje/assetler geri yüklenebilir çöp kutusunda.
- PNG sprite sheet, TexturePacker/Phaser JSON atlas ve animasyonlu WebP önizleme; tam sayı ölçeklendirme.
- Ayarlar: bağlantı tespiti, sağlayıcı testi, kurulum rehberi ve ücretli sağlayıcı için günlük harcama sınırı. Görsel: Codex, Antigravity, Grok Build mevcut aboneliği; ComfyUI, Google, OpenAI, OpenRouter, Cloudflare. Claude metin/pixel SVG ve Ollama metin olarak listeleniyor.
- Geniş UI, çevre veya VFX'ye özel üretim modları ve kapsamlı katman editörü doğrulanmadı.

### Derinleştirme: alt özellikler ve doğrulama sınırları

Statik kaynak incelemesi: [ba655a50](https://github.com/krzysztofradomski/spritewright/tree/ba655a50c70531afc0b1831cf33acf75bd664cf6).

- **Kaynak durumu** mevcut aday/onay modeline ek olarak source da ayrı asset durumu. Provenance parentId, referans yolları, prompt, model/sağlayıcı; teknik inspection format, byteSize, alpha alanı, opaque bounds, sha256 ve uyarılar; pixelize işleminde gerçekten uygulanan palet saklanır. Notlar ve etiketler de kayıtta. [server/types.ts](https://github.com/krzysztofradomski/spritewright/blob/ba655a50c70531afc0b1831cf33acf75bd664cf6/server/types.ts).
- **Manuel temizlik:** Ayrı sprite cleanup editörü, yerel algoritmayla frame border, grid çizgisi ve küçük kalıntıları kaldırır; manuel silgi 4–160 px ayarlı, 12 adımlık undo ve yeni PNG sürümü olarak kaydetme var. Bu genel katmanlı çizim editörü değil ancak mevcut belgede eksik kalan somut manuel iyileştirme aracı. [sprite-cleanup-editor.tsx](https://github.com/krzysztofradomski/spritewright/blob/ba655a50c70531afc0b1831cf33acf75bd664cf6/src/components/sprite-cleanup-editor.tsx).
- **Animation metadata:** Her kare için kaynak dosya/asset ID, süre, görünürlük, sheet crop dikdörtgeni, anchor offset, anchor scale ve render box alanları. Döngü, tek oynatma veya ping-pong; dışa aktarma gizli kareleri atlar, anchor dönüşümlerini uygular ve ping-pong oynatma sırasını üretir. [tipler](https://github.com/krzysztofradomski/spritewright/blob/ba655a50c70531afc0b1831cf33acf75bd664cf6/server/types.ts), [sprite-export.ts](https://github.com/krzysztofradomski/spritewright/blob/ba655a50c70531afc0b1831cf33acf75bd664cf6/server/sprite-export.ts).
- **Bilinmeyen:** Sağlayıcı oturumlarının gerçek uyumluluğu, otomatik grid tespit kalitesi, anchor hizalaması ve atlas'ın hedef engine'de okunması çalıştırılmadı.

**GameArtCraft için incelenecek desen:** Yerel dosya ve metadata sahipliği, aday/onay iş akışı, sağlayıcı sağlık durumu, palette kilidi, üretim geçmişi ve tekrar deneme.

## 14. Gamelabs Studio

**Konumlandırma:** Tarayıcı tabanlı oyun görseli, animasyon, sprite sheet ve harita üretim/düzenleme ortamı; farklı 2D sanat stillerine açık. [Dokümanlar](https://gamelabstudio.co/docs/), [başlangıç](https://gamelabstudio.co/docs/getting-started/welcome).

### Üretim

- Karakter, NPC, yaratık, obje, item, ikon, VFX, texture, zemin ve arka plan; metin, mevcut görsel, eskiz veya önceki görünümü referans alma. Pixel art, elle çizilmiş, anime, fotogerçekçi ve başka stiller.
- Kamera açısı ile karakter yönünü bağımsız seçme; önceki görünümü referans alarak ön/yan/arka/üst görünümler.
- Yerel pixel grid'e uygun sanat üretimi iddiası; karakter/VFX için chroma arka plan. Chroma'yı animasyon boyunca koruyup son aşamada alpha elde etme; yarı saydam VFX piksellerini koruma iddiası.
- Wizard: Image, Animation veya Game Sprite Sheet hedefi seçilerek adım adım üretim. Freeform: birden çok aday/hareket, geçmiş, model ve ileri seçenekler aynı anda; iki mod arasında geçmişi kaybetmeden geçiş.
- [Üretim rehberi](https://gamelabstudio.co/docs/getting-started/first-game-asset), [ürün](https://gamelabstudio.co/).

### Animasyon ve editörler

- Temel görselden herhangi bir metin hareketiyle video, loop ve süre ayarları; MP4/WebM. Video Editor başlangıç/bitiş karelerini kesme, loop önerisi ve önizleme; bu aralık sonraki sprite sheet üretimine aktarılıyor.
- Sprite sheet FPS, satır/sütun, kare boyutu, padding ve alpha çıkışı; sheet'i tek görsel dokümanı olarak açıp düzenleme.
- Image Editor: layer sırası, görünürlük, ad, opaklık, multiply/screen/overlay; fırça, silgi, bucket fill, eyedropper, blur, metin katmanı; dikdörtgen/magic-wand seçimi, tolerance, feathering, taşıma ve ölçekleme.
- Seçili bölgeyi prompt ile doldurma/inpaint, tuvali genişletme, obje/arka plan değişikliği; kaynak görseli ayrı katmanda koruma.
- [Görsel editör](https://gamelabstudio.co/ai-image-editor), [video editör](https://gamelabstudio.co/docs/editors/video-editor), [sprite sheet düzenleme](https://gamelabstudio.co/docs/editors/editing-spritesheets).

### Harita ve çevre

- Top-down, izometrik ve side-scrolling harita projeleri, terrain/overlay/prop katmanları, nesne footprint'i, grid ölçüleri, fırça/fill/silgi.
- Seamless texture ve wang tiles, basit/standart/47-tile blob transition; terrain, linear, prop, tile ve background rolleri.
- Side-scroll segment ekleme/sıralama/değiştirme, Extend Left/Right komşu görüntü bağlamı, ön/orta/arka katmanlara parallax ayırma.
- Tileset PNG, harita JSON (katman ve nesne yerleşimi), birleştirilmiş harita görseli. Oyun motorunda JSON'u runtime'a bağlamak kullanıcıya ait.
- [Top-down](https://gamelabstudio.co/docs/maps/top-down-maps), [side-scrolling](https://gamelabstudio.co/docs/maps/side-scrolling-maps), [export](https://gamelabstudio.co/docs/maps/map-saving-and-exports).

### Organizasyon ve entegrasyon

- Project → folder → asset (yeniden kullanılabilir karakter/obje/efekt) → generation; bir asset sayfası kaynak görsellerini, farklı açıları, animasyonları ve sheet geçmişini bir arada tutuyor. Ayrı harita projeleri, paletler.
- MCP ve REST, servis API anahtarı, iş/artifact çıktıları; Unity, Godot, Unreal, GameMaker ve Construct uyumlu asset çıktıları.
- Kendi kredi sistemi, tek seferlik kredi paketi veya aylık plan; kullanılmayan kredilerin taşındığı belirtiliyor. Kendi ChatGPT aboneliği ve local-first dosya çalışma ortamı doğrulanmadı.
- [Doküman merkezi](https://gamelabstudio.co/docs/), [SSS](https://gamelabstudio.co/faq).

### Ayrıntılı kontrol modeli

- Kamera yönü, projeksiyon (perspektif, ortografik, izometrik, üç çeyrek üstten) ve karakterin baktığı yön ayrı semantik girdilerdir. Üretim zincirinin tüm aşamalarında aynı değerler taşınır; prompt içinde tekrar edilmeleri önerilmez. [Wizard ayarları](https://gamelabstudio.co/docs/asset-workflows/wizard/goal-type-orientation)
- Freeform görünüm galerisi kamera × karakter yönü kombinasyonları üzerinden çalışır; her görünümün kendi üretim bağlamı vardır. Proje paleti, asset'e özel palet veya paletsiz üretim seçilebilir. Palet rehberliği tam renk eşitliği garantisi değildir. [Görünüm ve palet](https://gamelabstudio.co/docs/asset-workflows/freeform/orientation-palettes-views)
- Harita editörü Fill işlemini prop katmanında sunmaz; prop footprint'i hücrelerle ölçülür ve yerleştirme işgal edilen alanı dikkate alır. Side-scroll segmentleri konumlu ekleme, değiştirme, birleştirme ve kaldırma işlemlerine sahiptir. [Harita araçları](https://gamelabstudio.co/docs/maps/map-editor-tools-and-layers)
- Düzenleme kılavuzu kaynak görselden bağımsız düzeltme katmanlarını ve oyun içi gerçek boyutta son kontrolü öneriyor. Pixel art için tam sayı ölçek öneriliyor. [Görsel araçları](https://gamelabstudio.co/docs/editors/image-tools-layers-selections)

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **Palette inheritance:** Asset proje paletini miras alabilir, kendi paletini veya hazır preset seçebilir ya da paletsiz çalışabilir. Palet metadata'sı konu renkleriyle çakışmayacak önerilen chroma arka planını taşıyabilir; bu, alpha çıkarımı için somut proje verisi. [Palet tutarlılığı](https://gamelabstudio.co/docs/projects/palettes-and-consistency).
- **Sheet editörünün sınırı:** Tüm grid tek raster dokümandır; kare boyutu, padding ve satır/sütun bütünlüğü otomatik garanti edilmez. Doküman, hareket/timing sorununda video editöründen yeniden sheet üretmeyi, export sonrası dilimleyip loop seam ve texture bleeding kontrolünü öneriyor. Native bağımsız kare timeline olarak sınıflandırılmamalı. [Sheet editörü](https://gamelabstudio.co/docs/editors/editing-spritesheets).
- **Tileset türetilmiş veri:** Terrain/Linear rollerine uygun kaynaklar atanınca build yapılabiliyor; proje Built, Outdated veya Not Built durumu gösteriyor. Kaynak ekleme/değiştirme/rol değiştirme mevcut atlas'ı stale yapabilir. Geçiş geometrisi doğru olsa bile ışık ve ölçek tutarsızlığı dikiş üretebilir. [Tileset builder](https://gamelabstudio.co/docs/maps/tileset-building-and-transitions).
- **API iş/artifact sözleşmesi:** Kuyruk ve tahmini bekleme bilgisi, queued/processing/completed/failed durumları; kuyruktaki updated_at değişmemesi tek başına stall değil. Bir iş birden fazla artifact/thumbnail/metadata döndürebilir. Geçici URL yerine proje tarafında kalıcı dosya tutmak öneriliyor. [Jobs ve artifacts](https://gamelabstudio.co/docs/developers/jobs-artifacts-and-downloads).
- **Bilinmeyen:** Uygulama girişi, gerçek chroma/yarı saydam VFX sonuçları, harita export şeması ve MCP çağrısı denenmedi. Temel üretim maliyetleri takip turunda bulundu.

### Erişim boşluklarının yeniden incelenmesi

- **Maliyet boşluğu kısmen kapandı:** [Resmî fiyat sayfası](https://gamelabstudio.co/pricing) 20 ücretsiz kredi; Indie $10/120 kredi, Pro $20/250, Studio $50/650 aylık olarak listeliyor. Temel artwork 0,5 kredi; düşük kalite animasyon ve spritesheet 1 kredi. Daha yüksek animasyon kalitesi ek kredi tüketiyor. Tüm planlarda özellikler, API/MCP ve ticari kullanım dahil; krediler süresiz olarak tanıtılıyor.
- **Fiyat örneği tutarsızlığı:** [API referansı](https://gamelabstudio.co/docs/api) örnek image yanıtında 1 kredi, video yanıtında 6 kredi gösteriyor. Bunlar örnek yanıtlar; fiyat sayfasının temel maliyetleriyle aynı kaliteyi temsil ettikleri belirtilmiyor. Kesin API işi maliyeti canlı istek olmadan doğrulanmadı.
- **VFX ve spritesheet teknik kontrolü:** API renk anahtarını otomatik belirleme, threshold, despill, saydam kenarda içe doğru yarıçap ve kuvvet, color-to-alpha temizleme ile opacity kontrollerini ayrı sunuyor. Böylece yarı saydam efektler için doğrudan kontrol sözleşmesi bulundu; görüntü kalitesi hâlâ test edilmedi. Görsel ve video oluşturma API'si kamera yönü ve özne yönünü ayrı kabul ediyor. [HTTP API](https://gamelabstudio.co/docs/api)
- **Harita çıktı sınırı:** [Dışa aktarım rehberi](https://gamelabstudio.co/docs/maps/map-saving-and-exports) JSON'un terrain, overlay, prop ve segment kayıtlarını yeniden kurmaya yarayan yapıyı taşıdığını, motor kaynaklarına eşlemenin kullanıcıya ait olduğunu doğruluyor. Gerçek JSON alanları ve indirilmiş örnek dosya hâlâ yok.

**GameArtCraft için incelenecek desen:** Asset'i dosya değil konu olarak modellemek; üretim zincirinde base art → angles → animation → sheet → edit/export ilişkisi; Wizard ve Freeform deneyimleri; oyun görseline özel manuel editör.

## 15. Aimagica

**Konumlandırma:** Ortak sanat yönünden farklı oyun asset kategorileri üreten, seçim ve paketleme odaklı web çalışma alanı. [Resmi ürün sayfası](https://www.aimagica.ai/).

### Üretim ve stil

- Character: kahraman/NPC/düşman, portre, tam boy ve varyantlar.
- Creature: boss, yoldaş, mount, canavar/bestiary, izole görsel ve varyantlar.
- Environment: dünya, landmark, level konsepti, sinematik geniş sahne/arka plan.
- Item & Icon: ekipman, loot, iksir, prop, tekil ikon ve ikon seti.
- 24 stil; referans görselden stil/palet çıkarma, proje genelinde görsel dil kilidi. Dark Fantasy RPG, Cozy Adventure gibi hazır tema başlangıçları; topluluktaki görseli referans/yeniden üretim girdisi olarak kullanma.

### Proje ve export

- Proje oluşturma, art direction, referans/palet, üret ve varyantları karşılaştır, shortlist/onay, asset tipine göre düzenleme.
- Yüksek çözünürlüklü orijinaller, mevcutsa şeffaf PNG; klasörlenmiş proje paketi, metadata JSON, art direction/prompt bağlamı ve lisans bilgisi.
- Topluluk galerisi, template, hesap/ücretli plan. Yerel masaüstü, Codex hesabı, manuel katman/pixel editörü veya ayrıntılı animasyon timeline doğrulanmadı. Site sprite/texture/video/3D akışlarını yalnız gerekli kontroller/çıktılar mevcut olduğunda sunduğunu belirtiyor; dört temel kategori dışındaki üretim araçları çalışır kabul edilmemeli.

### Derinleştirme: alt özellikler ve doğrulama sınırları

- **Kategori presetleri aslında brief girişleri:** D&D/RPG karakter, NPC portre, yaratık, dragon, alien, anime/chibi, mascot, pixel ve cyberpunk dahil yapılandırılmış başlangıç formları mevcut. Tool sayfası bu presetleri ortak Create ortamına yönlendiren başlangıç olarak tanımlıyor; her biri ayrı teknik jeneratör değildir. [Araçlar](https://www.aimagica.ai/tools).
- **Export sınırı:** Ana sayfa açıkça motor-özel paketlerin dahil olmadığını belirtiyor. Örnek manifest dört onaylı PNG ve iki bağlam dosyası; referans yükleme PNG/JPG/WebP en fazla 10 MB. Onaylı görsel sonraki üretimler için yeniden proje referansı olabilir. [Ürün](https://www.aimagica.ai/).
- **Lisans belirsizliği:** Lisans sayfası ticari yetkinin üretim anındaki plana bağlı olduğunu, uygun ücretli çıktının abonelik sonrasında da kullanılabildiğini, bağımsız stok/asset-pack olarak yeniden satışın kısıtlandığını açıklıyor. Video ve 3D beta, format garanti değil. Ana sayfada Hobby/Creator/Studio varken lisans tablosunda Free/Creator/Studio var; Hobby hakkı açık değil, plan ayrıntısı doğrulanmadan varsayılmamalı. [Lisans](https://www.aimagica.ai/license).
- **Erişilemeyen:** Projects doğrudan hesap istiyor; Create statik okumada yalnız marka başlığı döndürüyor. Dolayısıyla art-direction ekranının gerçek davranışı, varyant onay/shortlist ve export arşivi içerikleri gözlemlenmedi. [Projects](https://www.aimagica.ai/projects), [Create](https://www.aimagica.ai/create).

### Erişim boşluklarının yeniden incelenmesi

- **Plan fiyatları bulundu:** [Fiyat sayfası](https://www.aimagica.ai/pricing) 10 başlangıç kredisi, Hobby $2,99/60, Creator $4,99/200, Studio $7,99/400 aylık; Creator ilk ödeme kampanyası $2,49. Süresiz ek krediler 50/$2,99, 150/$5,99, 400/$12,99. Bunlar sayfada gösterilen değerlerdir.
- **Lisans çelişkisi doğrulandı:** Fiyat kartında ticari kullanım açıkça yalnız Studio altında yazıyor; [lisans tablosu](https://www.aimagica.ai/license) ise Creator ve Studio'yu kapsıyor, Hobby'yi listelemiyor. Lisans sayfası ödeme onayı ve işlem geçmişinin geçerli yetki kanıtı olduğunu belirtiyor. Hobby için kesin sonuç çıkarılamadı.
- **Erişim yeniden denendi:** [Create](https://www.aimagica.ai/create) yine yalnız marka metni döndürdü; [Projects](https://www.aimagica.ai/projects) açık şekilde giriş istiyor. Hesap gerektiren çalışma alanı ve gerçek export arşivi doğrulanmadı.

**GameArtCraft için incelenecek desen:** Sanat yönü → varlık türleri → aday seçimi → paket çıktısı; proje bağlamını metadata ve prompt ile taşımak; genel görsel üretimi oyun asset'ine özgü form üzerinden sunmak.

## 16. OhMyGame

**Konumlandırma:** Apache-2.0 açık kaynak beta masaüstü AI oyun yapım ortamı; Apple Silicon macOS ve x64 Windows. Tam oyun geliştirme, görsel üretim onun bir bileşeni. [Resmi giriş](https://www.ohmygame.ai/docs/), [repo](https://github.com/WhiteTowerAI/ohmygame).

### Canvas ve proje bağlamı

- Tasarım dokümanları, görsel, video, 3D ve ses aynı serbest board'da. Node'lar birbirlerini referans alabiliyor; karakter eskizi başka görsel, video veya rig'li 3D çıktıya dönüştürülebiliyor.
- Asset Library üretim sonuçlarını oyun projesinde kullanılabilir halde topluyor. Mevcut yerel proje klasörü içe aktarma, boş proje başlatma veya istekle oyun oluşturma.
- Agent: tasarım dokümanı, kod, asset üretimi, oynanış önizlemesi ve oyun testi. Ajan oyunu test edip sorunları düzeltebiliyor; ayrıca web araması, MCP ve plugin. Bu oyun yapım kapsamı GameArtCraft PRD'sinde yer almıyor.
- [Ürün](https://www.ohmygame.ai/), [doküman](https://www.ohmygame.ai/docs/).

### Üretim, düzenleme ve entegrasyon

- Modeller ayrı sağlayıcılarla bağlanıyor: görseller/sprite için Codex CLI yerel oturumu, OpenAI API anahtarı, OpenRouter, Volcengine/BytePlus; video için ayrı sağlayıcılar; 3D varlık, rigging ve animasyon için Meshy/Tripo/Hyper3D; ses için ayrı çözümler.
- Aseprite eklentisi ile düzenlenebilir pixel art, PNG sheet ve JSON animasyon metadata'sı; Tiled ile tile map, Blender ile düzenlenebilir kaynak ve GLB. Bunlar harici araçlara bağlı plugin'ler; yerleşik katmanlı raster editör veya native kare animasyon timeline olarak doğrulanmadı.
- Yerel ComfyUI workflow eklentisi; Godot, Unity, Unreal, Cocos Creator eklentileri. Yeni plugin hazırlamak için ajan destekli araç ve paylaşım marketi; izin modeli.
- [Plugin marketi](https://www.ohmygame.ai/plugins/), [ilk kurulum](https://www.ohmygame.ai/docs/first-run/).

### AI erişimi ve iş modeli

- Dahili ajanla model sağlayıcısı seçme ya da mevcut Claude Code, Codex, OpenCode CLI; özel/yerel endpoint ekleme, ilk adımı atlayabilme. Görsel sağlayıcı bağlantısı LLM bağlantısından ayrılmış.
- Yerel çalışma için OhMyGame hesabı gerekmiyor, yayınlamak için hesap. Açık kaynak ücretsiz uygulama; sağlayıcı faturası kullanıcıya ait. Normal ChatGPT oturumunun doğrudan OpenAI Image API erişimi olmadığı, Codex CLI'nın ayrı görsel sağlayıcısı olduğu açıkça belgeleniyor.
- [İlk kurulum](https://www.ohmygame.ai/docs/first-run/), [iş modeli](https://www.ohmygame.ai/about/).

### Derinleştirme: alt özellikler ve doğrulama sınırları

Statik kaynak incelemesi: [d6eac678](https://github.com/WhiteTowerAI/ohmygame/tree/d6eac67856583820f2ff2795851fc3787fae02f5).

- **Diskte açık canvas modeli:** `index.json`, `boards/<id>.json`, `documents/<id>.md`, `tables/<id>.json`, `assets.json`, `editor/<id>.json` ve `jobs.json`. Görsel layout ayrı, mantıksal node ve stable ID ayrı; bağlantılar promptSource/images/references/source alanlarından türetiliyor. Ajan olağan dosya araçlarıyla aynı içeriği değiştirebilir; revizyon karşılaştırması harici disk değişikliklerini algılıyor. Birden çok board, iç içe grup, undo/redo belgelenmiş. [Canvas & agent](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac67856583820f2ff2795851fc3787fae02f5/docs/canvas-agent.md).
- **Pixel preset ayrımı:** Coarse/classic/fine yoğunluklarına göre hedef palet (8,16,48 renk), gölgeleme kısıtları, logical cell boyutu ve nearest-neighbor görünümü prompta yazılıyor; bunlar sağlayıcının kesin uyguladığı pixel grid/renk sınırı veya son işlem garantisi değil. Idle/walk/run/attack/hurt/down presetleri ve farklı grid biçimleri belgeleniyor. Karakter Action Set tek referansı altı ayrı statik sheet node'unda kullanıyor; frame splitting/GIF bileşimi gerekir. [Canvas & agent](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac67856583820f2ff2795851fc3787fae02f5/docs/canvas-agent.md).
- **Bağımsız background removal node:** Tek kaynak ve ayrı model seçimi; prompt veya output-size kontrolü yok. Node oluşturmak ücretli işi başlatmıyor. Generatif cutout'tan ayrı işlem. [Canvas & agent](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac67856583820f2ff2795851fc3787fae02f5/docs/canvas-agent.md#L414).
- **İş tekrar kullanımı:** Ajan aynı çözülmüş ayarlardan mevcut çıktıyı alabilir, açık regenerate ile yeni varyant ister; UI Generate her seferinde yeni iş açar. Ajan beklemeyi keserse başlamış sağlayıcı işi bitmeye devam edebilir; henüz bağımlılığı tamamlanmamış iş başlatılmaz. [Canvas & agent](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac67856583820f2ff2795851fc3787fae02f5/docs/canvas-agent.md#L310).
- **İçe aktarma:** Markdown/text doküman, CSV/TSV tablo, yaygın görüntü/video/ses ve GLB library node'u; diğer dosyalar proje-relative file node. Klasör import'u yapıyı koruyarak ilişkili texture/atlas dosyalarını birlikte tutar. Asset çalışma dosyalarını oyun build'ine otomatik dahil etmekten ayrıdır. [Canvas & agent](https://github.com/WhiteTowerAI/ohmygame/blob/d6eac67856583820f2ff2795851fc3787fae02f5/docs/canvas-agent.md#L345).
- **Bilinmeyen:** Masaüstü uygulaması ve eklentiler çalıştırılmadı; provider/model uyumluluğu, zamanlama, üretilen sheet'lerin gerçek piksel uyumu ve Aseprite/Tiled/Blender roundtrip davranışı test edilmedi.

### Erişim boşluklarının yeniden incelenmesi

- [Resmî eklenti kataloğu](https://www.ohmygame.ai/plugins/) 40 eklenti listeliyor. Aseprite v0.1.1 Beta, yerel Aseprite üzerinden çalışmayı anlatan tek skill sağlıyor; kendisi bağımsız native piksel editörü veya Aseprite uygulamasını paketleyen eklenti değil. PNG sheet/JSON ve hedef motor kontrolü eklenti dokümanında var, gerçek roundtrip çalıştırılmadı. Yeni bir topluluk eklentisi PNG pixel art için canvas içinde 1×/2×/5× önizleme vaat ediyor; kaynak veya canlı işlev denetlenmedi.

**GameArtCraft için incelenecek desen:** İlk kurulum, kullanıcıya ait sağlayıcı hesabı, model yeteneklerine göre bağlantı seçimi, asset ve dokümanların aynı canvas'ta bağlanması, genişletilebilir editör entegrasyonları.

## Takip turu — kalan erişim ve doğrulama engelleri (28 Kasım 2026)

Önceki araştırmadaki boşluklar tekrar tarandı. Kamuya açık alternatif resmî sayfalar, teknik referanslar, gizlilik/koşul metinleri ve arama indeksleri kullanıldı. Önceki bağlantı denetimi tarihsel ölçüm olarak yukarıda korunuyor; bu takip turu o sayıların üzerine eklenen ayrı bir araştırmadır.

| Durum | Sonuç |
| --- | --- |
| PixelLab | Plan tutarları ve saklama istisnaları doğrulandı; ücretsiz MCP yetkisi ve ek üretim kotaları çelişkili. |
| SpriteLab | UI Kit parametreleri ve eklentinin henüz yayımlanmaması netleşti; gerçek UI ihracı ve exact-size plan istisnası açık. |
| SpriteCook | 14 Aralık saklama geçişi ve iptal durum sözleşmesi bulundu; iş iptalinde kredi iadesi kesin değil. |
| Sprixen | Eski hedef tarihi bulunan üç yol haritası maddesi için yayın kanıtı bulunamadı. |
| Retro Diffusion | Kamusal fiyatlar güncellendi; belgelenen özel/legacy plan kotasının satış yolu bilinmiyor. |
| Sprite AI | Kamusal galeri ile kendi ürettiği içerik lisansı ayrıldı; ücretsiz ve tek seferlik kredi kullanım hakları kesin değil. |
| SpriteForge | Resmî koşullar okunabiliyor; canlı editör ve işlem bazında sağlayıcı seçimi bilinmiyor. |
| Ludo.ai | Güncel EULA PDF'i açıldı; model değişimleri ve filigran koşulları netleşti; MCP anahtar gerektiriyor. |
| Scenario / Layer | Ek saklama, maliyet, model ve ihracat mekanizmaları belgelerden bulundu; hesap içi davranış test edilmedi. |
| Kitforge2D | Korece koşullar ve sağlayıcı bilgisi bulundu; fiyat kartları ve gerçek çıktı örnekleri hâlâ eksik. |
| Codex Asset Forge / Spritewright | Sabitlenmiş resmî depo kaynaklarına erişim var; uygulamanın uçtan uca çalışması, AI sağlayıcısı ve motor çıktısı denenmedi. |
| Gamelabs Studio | Fiyatlar ve API'nin chroma/alpha sözleşmesi bulundu; gerçek harita JSON örneği ve görüntü sonucu eksik. |
| Aimagica | Ücretler bulundu; Hobby lisansı belirsiz, özel çalışma alanı giriş arkasında. |
| OhMyGame | Aseprite eklentisinin skill niteliği doğrulandı; yerel uygulama ve harici araçlarla roundtrip denenmedi. |
| Arşiv adayları | Pixelwright resmî site ve bağlantı kılavuzu bulundu; Glob ve SpriteKiln resmî depoları yine 404. |

Giriş veya ücretli API anahtarı isteyen alanlara anonim erişim sağlanamadı. MCP protokol uç noktalarının normal web isteğiyle açılmaması ürünün sunulmadığını kanıtlamaz. Bu turda hesap oluşturulmadı, ödeme, gerçek üretim, kurulum veya harici kod çalıştırması yapılmadı.

## Genel sınırlamalar

- Envanter statik sayfa okumasına dayanır; giriş arkasındaki arayüzler ve JavaScript ile sonradan yüklenen içerik eksik kalmış olabilir.
- Bağlantı verilen sayfaların hepsi her alt iddiayı tek başına içermeyebilir; bir madde grubundaki bağlantılar birlikte okunmalıdır.
- Fiyat, limit, beta durumu ve yol haritası hızla değişebilir; karar vermeden önce ilgili sayfa yeniden kontrol edilmelidir.

## Derinleştirme turunun ürün tasarımı açısından sonuçları

Aşağıdaki çıkarımlar uygulanmış veya onaylanmış kapsam değil, gözlemlenen mekanizmaların GameArtCraft'ın local-first ve geniş 2D vizyonuna olası katkılarıdır.

| Özellik ailesi | Öğrenilen ayrıntı | İncelenecek yaklaşım |
| --- | --- | --- |
| Üretim bağımlılıkları | PixelLab iş bitmeden kaynak kimliği verir; SpriteCook animasyon run kaydı; OhMyGame çözülmüş koşuları tekrar kullanır | Kaynak, iş ve türev varlık kimliklerini ayrı tutma; bağımlılık tamamlanınca devam etme |
| Stil tutarlılığı | Sprixen aday stil panosunu seçtirir; Layer referans setlerini model yeteneğine uyarlar; Gamelabs varlık düzeyinde palet override sunar | Proje sanat yönü, seçilebilir referans nesnesi ve varlık özel ayarlarının açık önceliği |
| Yerel iyileştirme | SpriteCook alpha eşiği için tekrar AI çağrısı istemez; Spritewright temizleme ve geri alma sunar | Deterministik son işlemleri özgün çıktıdan türetmek; yeni üretimden ayırmak |
| Animasyon | PixelLab gövde ve yön seçimi, Spritewright kare bazlı süre/anchor ve ping-pong, Gamelabs video trim → sheet | Animasyonun kaynak görsel, hareket, kare, zamanlama ve dışa aktarım verisini ayrı modellemek |
| UI teknik teslimi | Codex Asset Forge nine-patch metadata yazıyor fakat gerçek atlas paketleme kanıtı sınırlı; SpriteCook dilimleme akışı sunuyor | Önizleme veya JSON dosyasını motorun gerçekten okuyabildiği çıktıyla karıştırmamak |
| Ortam ve harita | Gamelabs atlasın eskiyip eskimediğini takip eder; PixelLab ortak terrain tabanını yeniden kullanır | Kaynak tile değişikliğinin türetilmiş atlas ve harita çıktısına etkisini görünür tutmak |
| İnsan kalite kontrolü | Scenario workflow'da onay, Spritewright source/candidate/approved, Aimagica shortlist | Aday üretim ve kabul edilmiş oyun asset'ini ayrı durumlar olarak korumak |
| Second Brain | Layer referans seti/ajan talimatı, Codex Asset Forge manifest, OhMyGame açık disk canvas modeli | Tasarım dokümanını, kaynak referansını, üretim görevini ve teslim edilen dosyayı stabil kimliklerle bağlamak |
| Sağlayıcı farkları | Retro Diffusion web/API farklı referans sınırları; SpriteForge API/MCP ayrı kütüphane erişimi; OhMyGame model presetleri kesin grid garantisi değil | Sağlayıcı yeteneklerini iş ve arayüz bazında tanımlamak; izin ve çıktı garantisini ayrı doğrulamak |
| İş hataları ve tekrar | Sprite AI idempotency, SpriteForge kısmi teslim, SpriteCook iptal ve ilerleme alanları | Kullanıcıya başlatıldı/başarılı/kısmi/hatalı iş durumlarını göstermeyi, güvenli tekrar ve maliyet takibini sağlayıcıdan ayrıştırmak |

## Ek çıkarımlar (9–16. ürünler)

- Scenario ve Layer: kütüphane, referans setleri ve tekrar kullanılabilir üretim akışları.
- Kitforge2D ve Gamelabs: asset türüne göre üretim/düzenleme araçları ve motor dostu çıktı sözleşmeleri.
- Codex Asset Forge: tasarım dokümanını asset görevlerine dönüştürme, aday üretimi ve teslim metadata'sı.
- Spritewright: yerel kütüphane, onay, sağlayıcı tespiti ve palet tutarlılığı.
- Aimagica: ortak sanat yönü ve paketleme.
- OhMyGame: ajan ve görsel sağlayıcısını ayırma, canvas üzerinde proje bağlamı ve eklentiler.

---

## Belgelenmiş işlevlerden uygulamalı değerlendirmeye

Bu bölüm bir ürün kapsamı kararı veya tamamlanmış test raporu değildir. Aynı brief üzerinden yapılacak uygulamalı değerlendirmede özelliklerin tek tek kabulünü kolaylaştıran ölçüm senaryolarıdır. Farklı sağlayıcılarda aynı model veya ayar bulunmayabileceği için kullanılan model, plan, referans ve üretim ayarları her testte kaydedilmelidir.

| Senaryo | Özellikleri ayrı ayrı doğrulama | Başlangıç referansları |
| --- | --- | --- |
| Karakter ve stil | Aynı karakterin ön/yan/arka ve dört/sekiz yönü; kıyafet, oran, palet ve siluet; kamera ile yön ayrımı | PixelLab, SpriteLab, SpriteCook, Gamelabs, Kitforge2D |
| Hareket seti | Idle, walk, attack, hurt/death; yön başına hareket; kare sayısı, FPS, döngü, ayak hattı, pivot; tek karenin yeniden üretimi ve dışa aktarım | PixelLab, SpriteCook, Sprixen, Ludo.ai, Spritewright |
| UI kiti | Panel, buton, ikon, bar; normal/hover/pressed/disabled durumları, özgün boyut, şeffaflık, dilimleme, 9-slice ve metadata | SpriteCook, SpriteLab, Codex Asset Forge, Kitforge2D |
| Çevre | Tekrar eden tile, köşe/kenar/geçiş setleri, 47 hücre, çeşitli kamera açıları, katmanlı harita ve prop footprint | SpriteCook, PixelLab, Gamelabs, Layer, Sprixen |
| VFX | Patlama, duman ve büyü; yarı saydam kenarlar, sprite sheet, kare hizalama ve loop | Sprixen, PixelLab, Gamelabs, Kitforge2D |
| Manuel düzeltme | Yalnız seçili bölgede değişiklik, geri alma, katman görünürlüğü, crop/resize, alpha ve palet | SpriteLab, Sprite AI, SpriteForge, Gamelabs, Layer |
| Second Brain | Bir oyun brief'inden asset ihtiyacı çıkarma; referans değiştirme; geçmiş üretim bağlamı, karar ve dosya ilişkisi | Codex Asset Forge, Spritewright, Aimagica, Scenario, Layer, OhMyGame |
| Dosya teslimi | Onaylı/aday ayrımı, stabil kimlik, üretim metadata'sı, dosya adları ve ZIP/atlas/JSON; motor içe alma | Codex Asset Forge, Spritewright, SpriteLab, Ludo.ai |
| Üretim yönetimi | İki eşzamanlı iş, hata sonrası retry, iptal, kota mesajı, yeniden başlatınca durumun korunması | Codex Asset Forge, Spritewright, PixelLab, Retro Diffusion, Sprite AI |

Değerlendirme sonucunda her işlevin durumu ayrı kaydedilmeli: çalıştı / sınırlı çalıştı / başarısız / denenemedi. Bu turda bu senaryolar çalıştırılmadığı için herhangi bir ürünün başarı puanı veya kalite sıralaması verilmemiştir.

---

## Önceki keşif araştırmaları (arşiv)

Bu bölüm seçim yapılmadan önce toplanan bulguları ve teknik açık soruları korur. Bazı ürünlerin isimleri sonraki seçili incelemelerde tekrar geçebilir; bunlar tarihsel keşif kayıtlarıdır.

---

### Codex tabanlı yakın referanslar

Araştırma tarihi: 28 Kasım 2026. Aşağıdaki ürünler, GameArtCraft'ın yalnızca hedef kitlesiyle değil, kullanıcının mevcut ChatGPT hesabından yararlanma yaklaşımıyla da örtüşüyor. Bilgiler ürünlerin birincil kaynaklarına dayanıyor; uygulamalar henüz kurularak denenmedi.

| Ürün | GameArtCraft ile örtüşen yön | Temel kapsam farkı |
| --- | --- | --- |
| [Sprite Studio](https://github.com/johnkinyanjui/sprite-maker) | Yerel masaüstü çalışma ortamı, Codex ile üretim, animasyon, sprite sheet, asset paketleri | Sprite ve animasyon odaklı |
| [Pixel Studio](https://github.com/alanfrigo/pixel-studio) | Yerel Codex CLI, proje bazlı stil, asset kütüphanesi, düzenleme, animasyon, tileset, UI, export | Pixel art odaklı, yerel web arayüzü |
| [Agent Game Forge](https://github.com/0x0funky/agent-game-forge) | Local-first masaüstü IDE, Codex veya Claude Code, GPT Image, sprite ve parallax üretimi, sahne editörü | Tam oyun geliştirme IDE'si |
| [Image Cockpit](https://github.com/dreiachse-cyber/image-cockpit-for-codex-workflows) | Yerel Codex bağlantısı, üretim, bölgesel düzenleme, animasyon ve sprite sheet çıktıları | Yerel web uygulaması, pixel art odaklı |
| [Draft Canvas](https://draftcanvas.spade3.com/en/) | Ücretsiz açık kaynak macOS uygulaması, mevcut ChatGPT planı, Codex CLI, projeler, inpainting, arka plan kaldırma ve obje çıkarma | Genel görsel tasarım, oyunlara özgü değil |
| [CodexImage](https://github.com/Turbovadim/CodexImage) | Native masaüstü uygulaması, mevcut ChatGPT oturumu, sonsuz canvas, dallanan üretim geçmişi ve referanslar | Genel görsel üretim, oyun asset iş akışı odaklı değil |
| [Cameo](https://cameo.ink/) | Mevcut Codex CLI oturumunu API anahtarı olmadan görsel canvas ile kullanma | Genel görsel üretim |
| [Cozy Studio](https://github.com/gvastethecreator/cozy-studio) | Local-first görsel üretme, inceleme ve organize etme ortamı | Genel görsel stüdyo; güncel belgelerde önerilen sağlayıcı ChatGPT HTTP, arayüz tarayıcı tabanlı |
| [Aref](https://github.com/hw4n/aref) | Yerel referans panosu, görsel toplama, düzenleme, çevrimdışı kayıt, isteğe bağlı AI bağlantısı | Öncelikle referans panosu |

#### Öncelik

İlk olarak Sprite Studio ve Pixel Studio'yu oyun asset üretim akışları için; Draft Canvas ve CodexImage'ı masaüstü deneyimi, proje organizasyonu ve Codex entegrasyonu için incelemek mantıklı. Bu öneri ürün kapsamlarının karşılaştırılmasına dayanıyor, çıktı kalitesinin ölçülmesine değil.

GameArtCraft'ın bütün 2D oyun sanat tarzlarını kapsayan bir asset üretim, düzenleme ve proje hafızası ortamı olması hâlâ araştırılması gereken bir farklılaşma alanı. Bu özelliklerin rakiplerde kesinlikle bulunmadığı sonucuna varılmadı.

---

### Proje çalışma ortamı ve asset yönetimi referansları

Araştırma tarihi: 28 Kasım 2026. GameArtCraft'ın proje organizasyonu, yerel dosya yönetimi ve Second Brain kapsamı için yakın referanslar. Bu alanlarda bulunan ürünler her zaman bağımsız görsel üretim aracı değildir.

| Ürün | Örtüşen özellikler | Kapsam farkı |
| --- | --- | --- |
| [Makerune](https://makerune.luetzen.io/) | Masaüstü çalışma ortamı, düz dosya tabanlı projeler, Markdown hikâyeler, asset metadata, promptlar, paletler, ajan destekli planlama | Pixel art odaklı; isteğe bağlı görsel üretim harici sağlayıcının API anahtarına dayanıyor |
| [Sprite Sage](https://github.com/keystoneintelligence/spritesage) | Masaüstü AI üretim ve animasyon editörü, proje açıklaması ve referanslarıyla üretim, sürüm kurtarma, Godot çıktısı | OpenAI/Google API anahtarı veya yerel model; sprite animasyonu odaklı |
| [MakePixel](https://makepixel.ai/features/project-canvas) | Sonsuz proje canvas'ı, notlar, referans görseller, animasyonlar, asset kütüphanesi, bağlantılı assetler, sürüm geçmişi, AI ajanı | Pixel art odaklı tarayıcı uygulaması, hesap ve sunucu senkronizasyonu |
| [AssetHoard](https://assethoard.com/) | Local-first masaüstü oyun asset yöneticisi, etiketleme, semantik arama, engine formatları, yerel MCP sunucusu | Görsel üretim yerine mevcut assetleri bulma ve yönetme |
| [Grafite](https://www.grafite.app/) | Yerel moodboard, görsel kütüphanesi, notlar, renk ve etiket araması | Windows odaklı genel referans yönetimi |
| [Latent Library](https://github.com/erroralex/Latent-Library) | AI görselleri için yerel kütüphane, üretim metadata'sı, SQLite arama, görsel tekrar tespiti, çevrimdışı AI etiketleme | Görsel üretmek yerine üretilmiş görselleri arşivleme |

#### İnceleme önceliği

- Makerune: proje hafızasının gerçek dosyalarla tutulması ve planların görsel üretime bağlanması.
- MakePixel: assetlerin ilişkilerini, notları ve üretim geçmişini tek çalışma alanında görünür kılma.
- AssetHoard: oyun dosyalarını bilen asset yöneticisi ve yerel AI araması.
- Sprite Sage: proje bağlamına bağlı üretim ve animasyon düzenleme.

Bu karşılaştırma resmî ürün açıklamaları ve kaynak depolarına dayanıyor. Makerune'un web sayfası doğrudan açılırken 502 hatası verdi; ilgili satır resmî sayfanın indekslenmiş içeriğine dayanıyor ve tekrar doğrulanmalı. Uygulamalar uygulamalı olarak henüz test edilmedi.

---

### GameArtCraft — Yeni keşfedilen ürünler

Araştırma tarihi: 28 Kasım 2026. [PRD](../prd/vision.md) esas alınmış, [mevcut referans listesindeki](README.md) on ürün kapsam dışında bırakılmıştır.

Değerlendirme eksenleri: pixel art ile sınırlı olmayan 2D oyun görseli üretimi, düzenleme ve dışa aktarma, proje/asset organizasyonu, yerel çalışma ve kullanıcının kendi AI hesabıyla üretim. BYOK (Bring Your Own Key), kullanıcının kendi API anahtarını kullanmasıdır; PRD'deki ChatGPT hesabıyla Codex CLI bağlantısıyla aynı değildir. Local-first dosya yönetimi de AI çıkarımının mutlaka cihazda yapılması anlamına gelmez.

Öncelik, daha ayrıntılı ürün incelemesinin GameArtCraft'a sağlayacağı tahmini faydayı belirtir. Özellikler üreticinin resmi dokümanları, ürün sayfaları veya kaynak depolarından doğrulanmıştır; uygulamalar bizzat kurulup denenmemiştir. Doğrulanamayan özellikler yok kabul edilmemiştir.

#### 1. Doğrudan oyun görseli üretim platformları

| Ürün | Öncelik | İnceleme odağı |
| --- | --- | --- |
| SpriteShip | Çok yüksek | Geniş 2D kapsamı, düzenleme, proje sanat yönü, ajan entegrasyonu |
| Makko Art Studio | Çok yüksek | Koleksiyonlar, referans görselleri, üretim ve proje bağlamı |
| Kitforge2D | Yüksek | VFX, UI, animasyon, katmanlı arka plan, tileset |
| Rosebud AI | Yüksek | Asset türüne özel üretim, CLI/API ve model entegrasyonu |

##### SpriteShip

- **Doğrulanan kapsam:** Karakterler, animasyonlar, objeler, arka planlar, UI paketleri, arazi ve sprite sheet üretimi; kare seçimi, arka plan temizliği ve hizalama araçları; harita editörü. Boyanmış sahneler ve anime örnekleriyle pixel art dışına da çıkıyor. Proje sanat yönünü yeniden kullanan MCP/API entegrasyonu ve Codex dahil kodlama ajanlarıyla dışa aktarma akışı sunuyor.
- **GameArtCraft'a uyumu:** En yakın iş akışı referanslarından biri. Asset oluşturma, düzeltme, oyun motoruna aktarım ve daha sonra güncellenen asset'in yeniden alınmasını birlikte ele alması değerli.
- **Sınırlamalar:** Kredi tabanlı üretim ve SpriteShip API anahtarı kullanıyor. Yerel öncelikli masaüstü depolama veya ChatGPT aboneliğiyle doğrudan üretim doğrulanmadı.
- **Öncelik:** Çok yüksek.
- **Kaynak:** [Resmi ürün ve özellik sayfası](https://spriteship.com/).

##### Makko Art Studio

- **Doğrulanan kapsam:** Karakter, prop, arka plan ve konsept tasarımı; animasyona hazır kare çıkarımı, şeffaf arka plan ve sprite sheet çıktısı. Proje başına Collection, asset türlerine göre Sub-collection ve sonraki üretimlere bağlam sağlayan konsept referansları mevcut. Art Studio, Code Studio ve Sound Studio aynı asset kütüphanesini kullanıyor.
- **GameArtCraft'a uyumu:** Özellikle Second Brain ve proje bağlamında önemli. Sanat yönünü belirleyen referanslarla oyun içi kullanılabilir asset'leri ayrı türler olarak modellemesi incelenmeli.
- **Sınırlamalar:** Daha geniş bir oyun oluşturma platformunun bileşeni. Üretim için kendi art budget sistemini sunuyor; local-first masaüstü veya Codex CLI üzerinden kişisel ChatGPT hesabı doğrulanmadı.
- **Öncelik:** Çok yüksek.
- **Kaynaklar:** [Art Studio çalışma akışı ve Collections](https://blog.makko.ai/what-is-makko-art-studio-the-ai-game-asset-generator-built-for-game-developers/), [Makko resmi sitesi](https://www.makko.ai/).

##### Kitforge2D

- **Doğrulanan kapsam:** Tek karakter görselinden sekiz yön ve hareket oluşturma, animasyon karelerini seçme ve hizalama, patlama/büyü/duman gibi efektler, UI ikonları ve panelleri, katmanlara ayrılan arka planlar, JSON bilgisiyle tileset. Pixel art yanında cartoon, watercolor ve flat gibi stiller sunuyor.
- **GameArtCraft'a uyumu:** Asset türlerine göre uzmanlaşmış üretim ve son işlem ekranları için güçlü örnek. Özellikle VFX, paralaks arka planı ve UI kapsamı PRD ile örtüşüyor.
- **Sınırlamalar:** Aylık kredi sistemi kullanıyor. Yerel dosya tabanlı proje yönetimi, genel amaçlı asset kütüphanesi ve kendi ChatGPT hesabıyla üretim doğrulanmadı.
- **Öncelik:** Yüksek.
- **Kaynak:** [Resmi özellikler ve abonelik SSS](https://kitforge2d.com/).

##### Rosebud AI

- **Doğrulanan kapsam:** Oyun odaklı görüntü modeli sprite, VFX sprite, portre, UI, ikon, arka plan ve texture tile üretebiliyor; belirli asset türlerinde şeffaf arka plan, PNG/WebP çıktısı sunuyor. Resmi CLI, çıktı dosyasını yerel bir dizine yazabiliyor; dokümanda modelin GPT Image üzerine kurulduğu ve krediyle ücretlendirildiği belirtiliyor.
- **GameArtCraft'a uyumu:** Asset türüne göre model girdileri, çıktı biçimleri ve CLI üzerinden dosya üretimi açısından önemli. Salt prompt yerine oyun görseline özel parametreler sunması incelenmeli.
- **Sınırlamalar:** Yerel dosyaya CLI ile çıktı yazmak local-first proje kütüphanesiyle eşdeğer değil. Rosebud kredisi kullanılıyor; Codex CLI ile müşterinin kendi ChatGPT hesabından üretim farklı bir model. Sprite animasyonlarının pixel art dışındaki kapsamı bu incelemede doğrulanmadı.
- **Öncelik:** Yüksek.
- **Kaynak:** [Rosebud Image model dokümanı](https://rosebud.ai/docs/models/rosebud-image).

#### 2. Yakın referanslar: yerel çalışma, BYOK, görsel düzenleme ve asset yönetimi

Bunlar doğrudan oyun asset platformu olarak değil, GameArtCraft'ın çalışma ortamındaki belirli yetenekler için referans olarak değerlendirilmiştir.

| Ürün | Öncelik | İnceleme odağı |
| --- | --- | --- |
| Invoke | Çok yüksek | Yerel yaratıcı çalışma ortamı ve GPT Image BYOK |
| Ambit | Çok yüksek | Yerel AI görsel kütüphanesi ve üretim metadatası |
| Scumble | Yüksek | Masaüstü AI düzenleyici, BYOK, MCP |
| Eagle | Yüksek | Görsel Second Brain ve yerel asset yönetimi |
| Krita AI Diffusion | Orta-yüksek | AI ile manuel görsel düzenlemenin birleşmesi |
| ComfyUI | Orta | Yerel model ve tekrar kullanılabilir üretim akışları |
| Recraft Studio | Orta | Oyun ikonları ve vektör/raster tasarım iş akışı |

##### Invoke

- **Doğrulanan kapsam:** Windows, macOS ve Linux üzerinde çalışabilen açık kaynak yaratıcı ortam; katmanlı tuval, inpainting/outpainting, düğüm tabanlı iş akışları, proje bazlı panolar ve üretim metadata'sını saklayan galeri. Yerel modellerin yanı sıra kullanıcının sağlayıcı hesabından ücretlendirilen GPT Image gibi harici modelleri destekliyor.
- **GameArtCraft'a uyumu:** PRD'deki üretim, düzenleme ve kütüphane birleşimine ve uygulamadan bağımsız AI ücretlendirmesine en yakın genel amaçlı referans. Galeriden üretim ayarlarını geri yükleme özellikle önemli.
- **Sınırlamalar:** Genel yaratıcı ortam; oyun motoruna özel sprite sheet, UI paketi ve asset türü iş akışları bu kaynaklarda doğrulanmadı. GPT Image bağlantısı OpenAI API anahtarıyla yapılıyor, ChatGPT hesabıyla Codex CLI üzerinden değil.
- **Öncelik:** Çok yüksek.
- **Kaynaklar:** [Invoke resmi dokümanı](https://v7.invoke.ai/), [Harici modeller](https://v7.invoke.ai/users-guide/models/external-models/introduction/), [Galeri](https://invoke.ai/features/gallery/).

##### Ambit

- **Doğrulanan kapsam:** AI ile üretilmiş görsellerin yerel masaüstü kütüphanesi. Kaynak dosyaları taşımadan klasörleri kataloglama, üretim prompt/model/workflow metadata'sını ayrıştırma, SQLite tabanlı arama, filtreleme ve koleksiyonlar sunuyor. İsteğe bağlı Gemini özellikleri kullanıcının kendi anahtarıyla çalışıyor. Açık kaynak ve Tauri tabanlı.
- **GameArtCraft'a uyumu:** Yerel dosya yönetimi, üretim geçmişi ve aranabilir Second Brain tasarımına çok yakın. Dosyaların mevcut oyun proje dizininde kalabilmesi özellikle değerli.
- **Sınırlamalar:** Genel AI görsel kütüphanesi; kapsamlı oyun asset üretimi veya katmanlı editör doğrulanmadı. Resmi beta paketleri Windows ile sınırlı; macOS/Linux deneysel.
- **Öncelik:** Çok yüksek.
- **Kaynak:** [Geliştiricinin resmi kaynak deposu ve README](https://github.com/AsuraAce/ambit).

##### Scumble

- **Doğrulanan kapsam:** Açık kaynak masaüstü editörü; seçili bölgeleri AI ile düzenleme, katmanlar, PSD dışa aktarma ve yerel dokümanlar. OpenAI, Google ve diğer sağlayıcılara kendi API anahtarıyla bağlanabiliyor veya kullanıcının ComfyUI sunucusunu kullanabiliyor. MCP ile başka bir ajan editör komutlarını çalıştırabiliyor.
- **GameArtCraft'a uyumu:** Sağlayıcıya doğrudan ödeme, görsel düzenleme ve ajanla aynı editör üzerinde çalışma modeli için güçlü bir referans.
- **Sınırlamalar:** Önceliği görsel düzenleme; oyun asset organizasyonu doğrulanmadı. Windows sürümü mevcut, Linux paketleri üretici tarafından henüz denenmemiş, macOS sürümü planlanıyor. API anahtarı, Codex CLI hesap bağlantısı değil.
- **Öncelik:** Yüksek.
- **Kaynak:** [Resmi Scumble kaynak deposu](https://github.com/scumble-app/scumble).

##### Eagle

- **Doğrulanan kapsam:** Yerel kütüphanelerde görsel, video, font ve tasarım dosyası toplama; klasörler, etiketler, akıllı klasörler, derecelendirme ve filtreyle arama. Tek seferlik satın alma sunuyor. Dahili bulut depolama/senkronizasyon yerine yerel kütüphaneye dayanıyor ve dosyaları kütüphanesine kopyalayarak yönetiyor.
- **GameArtCraft'a uyumu:** Referans toplama, görsel arşiv ve Second Brain deneyimi için güçlü örnek. Yerel proje klasörünü doğrudan indeksleme ile kütüphaneye kopyalama arasındaki tasarım farkı değerlendirilmeli.
- **Sınırlamalar:** Oyun görseli üretimi temel ürün odağı değil; yerleşik Codex CLI/GPT Image üretim akışı doğrulanmadı.
- **Öncelik:** Yüksek.
- **Kaynaklar:** [Resmi ürün sitesi](https://en.eagle.cool/), [Yerel depolama ve senkronizasyon](https://en.eagle.cool/support/article/cannot-sync-content-same-license-key), [Destek dokümanları](https://en.eagle.cool/support/all-articles).

##### Krita AI Diffusion

- **Doğrulanan kapsam:** Krita üzerinde çalışan açık kaynak AI eklentisi. Seçim alanına üretim, canlı boyama, upscale, bölgesel prompt, referans görsel, çizgi/poz/derinlik kontrolleri ve üretim geçmişi sunuyor. Windows, macOS ve Linux üzerinde yerel veya uzak ComfyUI kullanılabiliyor.
- **GameArtCraft'a uyumu:** AI üretiminin manuel boyama ve hassas düzenlemeye engel olmadan editöre entegre edilmesi için iyi referans.
- **Sınırlamalar:** Bağımsız oyun asset çalışma ortamı değil, Krita eklentisi. Yerel çıkarım için donanım gereksinimi var. Proje düzeyinde AI bağlamı, oyun asset dosya yönetimi veya ChatGPT hesabı entegrasyonu doğrulanmadı.
- **Öncelik:** Orta-yüksek.
- **Kaynak:** [Resmi eklenti deposu ve özellikleri](https://github.com/Acly/krita-ai-diffusion).

##### ComfyUI

- **Doğrulanan kapsam:** Windows, Linux ve macOS için yerel kurulum ve masaüstü uygulaması; düğüm tabanlı görsel üretim/düzenleme altyapısı, tekrar kullanılabilir alt grafikler, şablonlar ve yerel API.
- **GameArtCraft'a uyumu:** Üretim adımlarını yeniden kullanma, model orkestrasyonu ve hazır iş akışlarını basitleştirilmiş arayüzle sunma konusunda referans.
- **Sınırlamalar:** Genel amaçlı üretim motoru; oyun varlığı odaklı dosya/proje yönetimini doğrudan sağladığı veya kişisel ChatGPT hesabına dayalı çalıştığı doğrulanmadı. Düğüm tabanlı kullanım, hedef kitle için gereğinden karmaşık olabilir.
- **Öncelik:** Orta.
- **Kaynak:** [Resmi ComfyUI kaynak deposu](https://github.com/Comfy-Org/ComfyUI).

##### Recraft Studio

- **Doğrulanan kapsam:** Oyun görselleri için özel kullanım sayfası olan genel tasarım platformu. Raster ve vektör üretimi, ikonlar, illüstrasyonlar, arka plan kaldırma, SVG dönüştürme ve prompt ile düzenleme sunuyor.
- **GameArtCraft'a uyumu:** Pixel art dışındaki UI ikonları, ölçeklenebilir vektörler ve illüstrasyon düzenleme için faydalı bir referans.
- **Sınırlamalar:** Oyun asset'lerinin yaşam döngüsünden çok genel görsel tasarıma odaklanıyor. Yerel proje kütüphanesi, oyun animasyonu iş akışı ve Codex CLI tabanlı hesap bağlantısı doğrulanmadı.
- **Öncelik:** Orta.
- **Kaynak:** [Resmi oyun asset üretimi sayfası](https://www.recraft.ai/generate/game-assets).

#### 3. Sonuç ve sonraki inceleme öncelikleri

- **Üretim ve düzenleme:** Önce SpriteShip ve Kitforge2D; asset türleri, animasyon kareleri, arka plan temizleme, hizalama ve motor çıktıları.
- **Proje bağlamı:** Makko ve Invoke; sanat yönü referansları, proje kapsamındaki üretimler, koleksiyonlar ve geçmiş üretimlerin yeniden kullanılması.
- **Yerel kütüphane:** Ambit ve Eagle; dosya sahipliği, indeksleme/kopyalama tercihleri, metadata ve görsel arama.
- **AI bağlantısı:** Invoke, Scumble ve Rosebud; sağlayıcı hesabından ücretlendirme, yerel editör ile uzaktaki üretimin ayrımı, ajan ve CLI iş akışları.

İncelenen ürünler arasında geniş 2D oyun görseli üretimini, yerel öncelikli masaüstü asset/proje yönetimini ve kullanıcının ChatGPT hesabıyla Codex CLI üzerinden GPT Image üretimini aynı ortamda birleştirdiği doğrulanmış bir ürün bulunmadı. Bu, araştırılan örneklerle sınırlı bir farklılaşma hipotezidir; pazarda böyle bir ürün bulunmadığına dair kesin iddia değildir.

---

### GameArtCraft — Derin rakip ve topluluk araştırması

Araştırma tarihi: 28 Kasım 2026. Önceki referans dosyalarında yer alan ürünler tekrar listelenmedi. Kitforge2D'nin beğenilen geniş 2D kapsamı, mevcut ChatGPT hesabıyla üretim, yerel dosya sahipliği, düzenleme ve proje hafızası önceliklendirildi. Ürünlerin kaynakları incelendi; kurulum ve çıktı kalitesi testleri yapılmadı.

#### 1. En yakın yeni uygulamalar

| Ürün | Doğrulanan özellikler | Farkı ve inceleme nedeni |
| --- | --- | --- |
| [Codex Asset Forge (UI Forge)](https://github.com/Brycetlm/codex-asset-forge) | Local-first macOS stüdyosu, mevcut Codex oturumu, Markdown tasarım dokümanlarından asset görevleri, stil referansları, toplu üretim, inceleme/onay, metadata ve oyun motoruna aktarım | En yakın teknik ve ürün referansı. Dokümana dayalı üretim ve proje hafızası özellikle değerli; kapsamlı animasyon editörü doğrulanmadı. Küçük, erken aşama açık kaynak proje. |
| [Spritewright](https://github.com/krzysztofradomski/spritewright) | Yerel üretim stüdyosu, mevcut Codex/Claude hesabı veya API anahtarı/ComfyUI, aday seçimi, ortak palet, atlas çıktısı | Ücretlendirme yaklaşımı aynı. Geliştirici animasyon tutarlılığını henüz çözmediğini belirtiyor. [Geliştiricinin Reddit paylaşımı](https://www.reddit.com/r/aigamedev/comments/1wxeup2/local_bringyourownai_sprite_pipeline_with/). |
| [Gamelabs Studio](https://gamelabstudio.co/) | Pixel art dışı stiller, çok açılı sprite ve animasyon, şeffaf görsel, asset yönetimi, görsel/video editörü, harita editörü, MCP ve API | Kitforge2D'ye yakın geniş üretim/düzenleme kapsamı. Kendi kredi modeli var. [Reddit lansmanı](https://www.reddit.com/r/aigamedev/comments/1pdd38n/generate_spritesheets_and_animations_for_your/), [Product Hunt](https://www.producthunt.com/products/gamelabs-studio). |
| [Aimagica](https://www.aimagica.ai/) | Karakter, yaratık, çevre, obje/UI ikonu; proje bazlı palet ve stil referansları, varyant seçimi ve metadata ile paket dışa aktarımı | Geniş 2D kapsamı ve sanat yönü organizasyonu değerli. Yerel masaüstü ve Codex hesabı entegrasyonu doğrulanmadı. |
| [Sprite Studio — Nhơn Lê](https://github.com/lenhonbp/sprite-studio) | Yerel web/çevrimdışı HTML stüdyosu, AI destekli karakter, prop, UI, düzenlenebilir kemik animasyonu, katmanlı VFX, doğrulama ve çoklu motor çıktıları | Önceki listede aynı isimle yer alan Sprite Studio (John Kinyanjui) ile farklı proje. VFX ve düzenlenebilir rig için özellikle yakın. Erken aşama depo. |
| [Gorest 2D Animation](https://github.com/nicholasopopol/2d-sprites-animation) | Codex destekli yerel sprite sheet üretimi, sahne kompozisyonu, katmanlar, metadata ve canlı önizleme | Görsel ajanla üretim ve çıktıyı sahnede test etme; geleneksel bağımsız masaüstü editörü yerine ajan odaklı web görünümü. |
| [Code Maestro Asset Studio](https://www.youtube.com/watch?v=dHHJ21yJ-mk) | Karakter, obje, çevre ve animasyon için toplu üretim; isim, etiket ve ilişkili assetler | Asset ailesi üretimi ile proje yönetimine yakın. Ürün güncel olarak playable reklam stüdyosuna da odaklanıyor; kişisel Codex hesabı doğrulanmadı. [Firmanın LinkedIn duyurusu](https://www.linkedin.com/posts/code-maestro_how-does-asset-creation-look-in-your-workflow-activity-7462408881726443520-hbpy), [resmi site](https://www.code-maestro.com/). |
| [My Magic Asset Workshop](https://buchedegato.itch.io/my-magic-asset-workshop) | Yerel, çevrimdışı Windows/Linux araç; karakter, eşya, çevre, VFX, çok yönlü animasyon, ortak stil/palet, atlas ve kütüphane | Görsel üretimi parametrik/prosedürel; GPT Image rakibi değil. Geniş asset kategorilerindeki çalışma deneyimi ve tek seferlik lisans açısından iyi örnek. [Geliştiricinin Reddit duyurusu](https://www.reddit.com/r/GameDevelopment/comments/1xxbdt8/i_created_an_asset_generator_after_11_months_of/). |
| [Klad](https://github.com/klad-app/klad) | İnsan ve AI ajanının birlikte çalıştığı çizim uygulaması; düzenlenebilir fırça darbeleri, animasyon, pixel art, CLI | GPT Image üretiminden ziyade ajan kontrollü hassas düzenleme için referans. [Geliştiricinin Reddit yorumu](https://www.reddit.com/r/aigamedev/comments/1xzw65t/are_you_guys_using_ai_for_the_art_part_of_the/). |

#### 2. Daha dar kapsamlı ama ilgili projeler

| Ürün | Neden ilgili? | Kaynak / durum |
| --- | --- | --- |
| AutoSprite | Tek karakter görselinden animasyon seti ve sprite sheet, tarayıcıda oynanış testi | [Geliştirici Reddit duyurusu](https://www.reddit.com/r/aigamedev/comments/1ogwg9f/i_built_a_tool_that_converts_one_character_image/), [Show HN](https://news.ycombinator.com/item?id=48824854). [Ürün sitesi](https://autosprite.io/) doğrudan açılmadı. |
| God Mode AI | Tek görselden oyun karakteri animasyonu ve sprite sheet | [Geliştiricinin Show HN duyurusu](https://news.ycombinator.com/item?id=44204181); güncel ürün durumu doğrulanmadı. |
| [Picxel](https://github.com/See-Sol-Lab/Picxel) | Codex ile referansı gerçek pixel grid ve saydam PNG'ye dönüştürme, toplu işlem | [Show HN](https://news.ycombinator.com/item?id=49726346). Karakter animasyonu yerine statik asset odaklı. |
| [Genex Desktop](https://github.com/genex-games/genex-desktop) | Açık kaynak masaüstü AI oyun geliştirme ortamı, görsel ve texture araçları, Codex dahil ajan bağlantısı | Tam oyun geliştirme ortamı; görsel stüdyo tek başına ana ürün değil. |
| [AI Game Asset Studio](https://github.com/aryanbarthwal/ai-game-asset-studio) | Yerel Ollama/ComfyUI tabanlı oyun görseli üretim projesi | Erken aşama; proje hafızası ve animasyon işlevleri mevcut kabul edilmemeli. |
| [SpriteRelay](https://github.com/SpriteRelay/aseprite-mcp) | Aseprite için Codex/Claude uyumlu yerel MCP, düzenleme, sprite animasyonu, önizleme, toplu işlemler | Bağımsız üretim stüdyosu değil; mevcut editöre ajan bağlantısı. [itch.io](https://emirhan-kilic.itch.io/aseprite-mcp). |
| [GameSpriteForge](https://github.com/MightyKartz/GameSpriteForge) | Codex gibi ajanlara Godot asset hazırlama ve yönetme CLI'ı | GUI stüdyo değil, üretim sonrası işleme ve teslim araçları. |
| [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) | Codex tabanlı karakter, obje, VFX, sprite sheet, katmanlı harita ve motor çıktıları | Bağımsız uygulama değil, önceki Agent Game Forge ile ilişkili skill ve işlem hattı. |
| [sprite-gen](https://github.com/aldegad/sprite-gen) | Mevcut Codex/Grok hesabıyla görsel üretimi ve kare bazlı atlas hazırlama | CLI/skill; üretim sağlayıcısı ve kare işleme tasarımı faydalı. |
| [ComfyUI Text-to-Sprite MCP](https://github.com/Noamcelermajer/comfyui-text-to-sprite-mcp) | Yerel GPU'da oyun spriteları, ikonlar, karakter dönüşleri, animasyon, tile ve VFX üretimi | Bağımsız grafik arayüz değil; ajan araçları için teknik referans. |

#### 3. Takip listesi (daha düşük doğrulama seviyesi)

Bu ürünleri doğrulanmış eşdeğer uygulama olarak kabul etmeden önce indirme/sunum ve güncel özelliklerini kontrol etmek gerekir.

- [Game Sprite Studio](https://gamespritestudio.com/): Resmi sayfanın indekslenmiş içeriğinde yerel masaüstü asset stüdyosu ve kendi AI sağlayıcısı belirtiliyor. Doğrudan sayfa 502 hatası verdi.
- [PixelForge](https://pixel-2d.com/): Site local-first masaüstü, farklı stiller, karakter, animasyon, UI ve parallax kapsamı iddia ediyor. Ekran görüntüsü henüz yok; dağıtım paketleri/gerçek çalışma durumu test edilmedi. Product Hunt'taki fotoğraftan RPG karakteri üreten aynı isimli başka bir araçla karıştırılmamalı.
- [MakeGame](https://makegame.ai/): Resmi indekslenmiş sayfada canvas üzerinde karakter, UI kit, tile ve yürüyüş animasyonu üretim akışları var. Doğrudan erişim 403 hatası verdi.
- [Wizdom](https://wizdom.pro/): [Geliştiricinin MVP duyurusu](https://www.reddit.com/r/aigamedev/comments/1pumgzu/working_on_a_game_assets_generator_using_ai/); tutarlı 2D asset üretimi hedefliyor. Güncel site erişimi 502 hatası verdi.
- [shipshit.games](https://github.com/shipshitgames/shipshit.games/issues/1): Geliştiricinin mevcut Codex hesabıyla yerel sprite üretimine ilişkin PRD'si var. Görevin kapalı olması tek başına çalışan özelliği kanıtlamıyor.

#### 4. Platform taraması ve sınırlar

| Platform | Tarama sonucu |
| --- | --- |
| Reddit | r/aigamedev, r/GameDevelopment, r/SideProject, r/godot gibi topluluklara yönelik aramalar: özellikle Spritewright, AutoSprite, Gamelabs Studio, My Magic Asset Workshop, Klad ve Wizdom geliştirici paylaşımları bulundu. |
| GitHub | `Codex CLI`, `local-first`, `game asset studio`, `sprite pipeline`, `subscription` ve `VFX` kombinasyonları: Codex Asset Forge, Gorest, Spritewright, Nhơn Lê Sprite Studio ve teknik araçlar bulundu. |
| X/Twitter | `sprite generator`, `spritesheet generator`, `game assets`, `AI studio`, `Codex` kombinasyonlarıyla kamusal indeks tarandı. İlgili doğrudan geliştirici gönderileri güvenilir biçimde erişilemedi; X'in tamamı taranmış sayılmamalı. |
| Product Hunt | Oyun asset ve animasyon lansmanları tarandı; Gamelabs Studio doğrulandı. |
| Hacker News | Show HN aramalarında AutoSprite, Picxel ve God Mode AI geliştirici duyuruları bulundu. |
| itch.io | Yerel asset üretim araçları ve editör eklentileri tarandı; My Magic Asset Workshop ve SpriteRelay bulundu. |
| YouTube ve LinkedIn | Code Maestro'nun kendi ürün demosu ve şirket duyurusu bulundu. |
| Indie Hackers | Arama denendi; robots.txt erişim engeli nedeniyle sonuçlar incelenemedi. |
| Genel web | Ürün siteleri ve resmi depolar üzerinden özellikler çapraz kontrol edildi. |

#### 5. GameArtCraft açısından sonuç

Tasarım/üretim gereksinimleri ve kişisel Codex hesabı için **Codex Asset Forge**; aynı AI aboneliğini kullanma ve yerel asset seçme hattı için **Spritewright**; Kitforge2D benzeri geniş üretim ve düzenleme için **Gamelabs Studio**; proje sanat yönü için **Aimagica**; düzenlenebilir animasyon/VFX için **Nhơn Lê Sprite Studio** en yüksek öncelikle incelenmeli.

Topluluk paylaşımlarında tekrarlanan sorunlar: stil tutarlılığı, animasyon karelerinin hizalanması, şeffaflık, farklı asset türlerini aynı paletle üretme, çıktıların düzenlenmesi ve kredi maliyeti. Bunlar bireysel geliştiricilerin deneyimleri; temsil edici pazar anketi olarak yorumlanmamalı. GameArtCraft'ın geniş 2D sanat kapsamı, yerel proje hafızası ve Codex hesabını aynı üründe birleştirme hedefi hâlâ anlamlı bir farklılaşma hipotezi.

---

### GameArtCraft — Derin keşif, 2. tur

Araştırma tarihi: 28 Kasım 2026. [PRD](../prd/vision.md) esas alındı. `docs/references` altındaki dosyalarda daha önce adı geçen ürünler bu listeye alınmadı. Aranan profil: [referans listesindeki](README.md) Kitforge2D, Codex Asset Forge, Spritewright, Gamelabs Studio ve Aimagica benzeri, geniş 2D oyun görseli üretimi, düzenleme, asset organizasyonu ve proje bağlamı sunan, tercihen yerel masaüstü çalışan ve kullanıcının kendi hesabını kullanan uygulamalar.

#### Okuma rehberi

- **Hiçbir uygulama kurulmadı veya çalıştırılmadı.** "Doğrulandı", özelliğin çalıştığının değil, birincil kaynakta bulunduğunun ifadesidir.
- **K** = kaynak kodunda ilgili entegrasyon görüldü. **R** = resmî depo README'si veya dokümanı. **S** = resmî ürün sitesi. Özellik listeleri aksi belirtilmedikçe geliştiricinin kendi beyanıdır.
- Yıldız, sürüm ve tarih bilgileri araştırma günündeki GitHub API değerleridir. Yeni projelerin çoğu çok küçük ve erken aşamada.
- "Lisans yok", depoda GitHub'ın tanıdığı bir lisans bulunmadığı anlamına gelir. Bu projelerden izinsiz kod alınmamalı.

#### 1. Önce okunması gereken bulgu: ChatGPT bağlantısının koşulları

PRD, kullanıcının kendi ChatGPT hesabıyla Codex CLI üzerinden GPT Image üretimini öngörüyor. OpenAI'nin güncel dokümanları bu konuda iki önemli kısıt gösteriyor:

1. [Codex app-server dokümanı](https://learn.chatgpt.com/docs/app-server) ("Auth endpoints"): app-server kimlik doğrulamasıyla yapılmış **yerel veya açık kaynak** uygulamalar bunu kullanmaya devam edebilir, ancak Sign in with ChatGPT'ye geçiş öneriliyor. Aynı bölüm, app-server kimlik doğrulamasının **ticari veya barındırılan hizmetlerde hiçbir zaman izinli olmadığını** söylüyor.
2. [Sign in with ChatGPT önizleme sınırlamaları](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations.md): ChatGPT plan kullanımı bu yeni yoldan yapıldığında, app-server üzerinden de olsa, **görsel üretimi desteklenmeyen araçlar arasında**. [Hızlı başlangıç](https://developers.openai.com/siwc/quickstart.md) sayfasına göre ticari iş ortaklarına erişim sınırlı deneme aşamasında; plan kullanımı açık kaynak ortaklarına ve seçilmiş özel istemcilere açık.

Sonuç (yorum, hukuki görüş değil):

- Aşağıdaki ürünlerin kullandığı "yerel Codex oturumu + yerleşik görsel üretimi" yolu bugün teknik olarak örnekleniyor, fakat **GameArtCraft ticari olacaksa izinli olduğu varsayılmamalı**.
- Yeni önerilen SIWC yolu şu an GPT Image ihtiyacını karşılamıyor.
- Teknik mimariden önce ürünün lisans/ticari modeli netleştirilmeli ve gerekiyorsa OpenAI'den yazılı açıklama alınmalı. Sağlayıcı katmanı değiştirilebilir tasarlanmalı (Codex yerel oturumu, API anahtarı vb.).
- Aynı soru [openai/codex tartışması #48837](https://github.com/openai/codex/discussions/48837)'de ücretli bir macOS görsel uygulaması için sorulmuş (28 Eylül 2026); kontrol sırasında yorum görünmüyordu.
- `~/.codex/auth.json` dosyasını doğrudan okuyan araçlar da var (ör. [gpt-image-2-skill](https://github.com/Wangnov/gpt-image-2-skill)). Bu yaklaşım örnek alınmamalı; incelenen kaynaklarda bunun üçüncü taraflar için onaylandığına dair bir ifade görülmedi.

#### 2. Yüksek öncelikli kısa liste

| # | Ürün | Çalışma biçimi / platform | Kendi ChatGPT/Codex hesabı | Neden incelenmeli | Kanıt |
| --- | --- | --- | --- | --- | --- |
| 1 | [Asset Forge](https://github.com/Gio-Bruno/game-asset-generator) | Native masaüstü; macOS Apple Silicon, Windows x64 | Evet, Codex app-server | PRD'ye teknik ve ürün olarak en yakın bulgu | K, R |
| 2 | [OhMyGame](https://github.com/WhiteTowerAI/ohmygame) | Masaüstü; macOS Apple Silicon, Windows x64 | Evet, "Codex CLI" görsel sağlayıcısı | En olgun görünen, canvas + eklenti + çoklu sağlayıcı | K, R, S |
| 3 | [AI 游戏工作台 (Game-Workbench)](https://github.com/xingchenxizhu/Game-Workbench) | Yerel web; ağırlıkla Windows | Evet, Codex app-server | En geniş asset türü ve düzenleme kapsamı | K, R |
| 4 | [Open Game Studio](https://github.com/GrinZero/open-game-studio) | Codex içi panel + yerel web; macOS | Evet, yerel Codex ve yapılandırılan araçlar | Proje hafızası: canvas, sürüm, karar kaydı | R |
| 5 | [Game Art Studio](https://github.com/cwp10/game-art-studio) | Yerel uygulama; kaynaktan macOS/Windows paketi | Evet, Codex; ayrıca Claude oturumu gerekli | Oyun görseline özel editör araçları | R |
| 6 | [AI Art Engine](https://github.com/Justin-sky/ai-art-engine) | Masaüstü; macOS, Windows, Linux | Codex görsel sağlayıcısı görülmedi; API anahtarı/yerel model | UI katman ayırma, 9-slice, motor çıktısı | R, S |
| 7 | [Gesso](https://github.com/pin705/gesso-studio) | Yerel web | Ajan MCP ile bağlanıyor; görsel modeli kullanmıyor | İnceleme, yorum ve revizyon döngüsü | R |

##### 2.1 Asset Forge

- Oyun anlatılınca sanat yönünü ve yeniden kullanılacak karakter, yapı ve prop kayıtlarını saklıyor; sonraki üretimler aynı stil ve referanslarla yapılıyor. "World" katalog görünümü, konuya göre gruplanan kütüphane, sohbete asset ekleyerek revizyon isteme.
- Sahne ve prop üretimi; 8 yöne kadar animasyon klipleri, atlas, kare, GIF, zamanlama JSON'u, ZIP dışa aktarımı. İşler kullanılan stil/referans kimlikleriyle SQLite'ta saklanıyor.
- Kodda `codex app-server`, ChatGPT oturum açma ve görsel üretim yeteneği kontrolü görüldü. Codex CLI 0.160.0 ile doğrulandığı belirtiliyor.
- **Sınırlar:** İncelenen metinde manuel piksel editörü, katman veya bölgesel inpainting belirtilmiyor. İmzasız/notarize edilmemiş paketler; geliştirici Windows arayüzünün ve tüm hareket/yönlerde gerçek üretim kalitesinin doğrulanmadığını yazıyor. MIT, 0 yıldız, ilk sürümler 3-4 Ekim 2026 (son sürüm v0.1.3). İsim, Kenney'nin Asset Forge'u ve listedeki Codex Asset Forge ile karıştırılmamalı.
- **Ders:** Konu (subject) merkezli kütüphane, idempotent iş kuyruğu, yön × hareket kapsama takibi.

##### 2.2 OhMyGame

- Tasarım dokümanı, görsel, video, 3D ve ses kodla aynı canvas'ta; Godot, Unity, Aseprite, Tiled gibi eklentiler; ajan olarak Claude Code, Codex veya OpenCode.
- [İlk kurulum dokümanı](https://ohmygame.ai/docs/first-run/), görsel/sprite için yerel Codex oturumunu, OpenAI API anahtarını veya başka sağlayıcıları sayıyor ve ChatGPT ile oturum açmanın OpenAI görsel API'sini kapsamadığını belirtiyor. Depoda Codex görsel sağlayıcısının kaynak dosyası mevcut.
- Apache-2.0, yaklaşık 3,9 bin yıldız, v0.0.0-beta.5.11 (24 Kasım 2026).
- **Sınırlar:** Ana ürün tam oyun yapımı; 2D asset stüdyosu onun bir parçası. Sprite kare düzenleme veya katmanlı editör doğrulanmadı. Intel Mac/Linux henüz yok; Windows paketi imzasız. Yayınlama için hesap gerekiyor.
- **Ders:** Sağlayıcı seçimi ve ilk kurulum akışı; eklenti mimarisi.

##### 2.3 AI 游戏工作台 (Game-Workbench)

- Beş alanda 27 araç beyanı: set üretimi, oyun UI kiti, yerel yeniden boyama, katman canvas'ı, PSD, arka plan silme, 8 yön ve kare/iskelet animasyonu, izometrik karo, harita editörü, ses ve planlama. Yerel dosyalı proje ve görev kaydı, set tarifleri.
- Kodda resmî `codex app-server --listen stdio://` çağrısı görüldü; dosya, kimlik bilgisine erişmediğini belirtiyor. Diğer arka uçlar: OpenAI uyumlu API, ComfyUI, SD WebUI.
- **Sınırlar:** Çince arayüz/doküman; Windows ana doğrulama ortamı; yalnız tarayıcı veya DeepSeek Harness eklentisi. Lisans yok, 5 commit, 0 yıldız; 27 aracın derinliği doğrulanmadı.
- **Ders:** Araçların çalışma alanlarına bölünmesi ve "görev oluştur → arka planda üret → sonucu geri doldur" akışı.

##### 2.4 Open Game Studio

- Referans, doküman, medya ve 3D assetleri görsel canvas'ta bağlama; yerel proje klasörü, SHA256 ve değişmez sürüm geçmişi, Markdown sürümleme, dondurulmuş üretim girdileri, brief → aday → onay → export akışı ve karar kaydı.
- **Sınırlar:** Alpha; macOS ve Node.js 24+; gömülü panel için MCP Apps destekleyen Codex istemcisi gerekiyor. Model hizmeti paketlenmiyor. Arayüz Çince. Bütünleşik 2D görsel editörü veya sprite animasyon araçları doğrulanmadı; 3D akışı belirgin. Çalışma alanı MIT, "Monster" modülü AGPL-3.0. 41 yıldız, v0.1.14.
- **Ders:** Second Brain için en yararlı örneklerden biri: sürüm sabitleme ve hangi girdiyle neyin üretildiğinin izlenmesi.

##### 2.5 Game Art Studio

- Sohbetle sprite sheet, emote sheet, tileset, normal map; çok katmanlı canvas, inpaint, katman çıkarma; onion skin, pivot, tek kareyi yeniden üretme; atlas/GIF/ZIP; 9-slice ve buton durumu editörleri; palet/reskin.
- Codex CLI imagegen üretim arka ucu, Claude Code CLI orkestratör; README API anahtarı kullanılmadığını belirtiyor.
- **Sınırlar:** İki ayrı hesap/CLI bağımlılığı; geliştirici CLI zincirinin yavaş ve daha çok token tükettiğini yazıyor. Korece, kişisel kullanım amaçlı, lisans yok, son güncelleme 17 Ağustos 2026. Proje bağlamı derinliği doğrulanmadı.
- **Ders:** GameArtCraft'ın editör özellik listesi için somut kontrol listesi.

##### 2.6 AI Art Engine

- Yerel çoklu proje alanları, düğüm canvas'ı, oyun arayüzü görselini katmanlara ayırıp PSD ve Unity/Godot koduna dönüştürme, 9-slice, 2D iskelet animasyonu, Spine ve atlas çıktısı, yerel görü modelleri, MCP sunucusu.
- Kendi API anahtarı (30+ sağlayıcı) veya ComfyUI/Ollama. Codex yalnız dışarıdan MCP ile bağlanan ajan olarak görüldü.
- GPL-3.0, yaklaşık 300 yıldız, v9.0.6 (26 Kasım 2026).
- **Sınırlar:** Kısa video, 3D ve oyun ekonomisini de kapsayan çok geniş ürün; arayüz karmaşıklığı riski. Belgeler ağırlıkla Çince.

##### 2.7 Gesso

- Proje başına "art bible"; ajan UI, ikon ve VFX assetlerini HTML/SVG olarak çiziyor; kullanıcı onaylıyor veya piksele yorum iğneliyor; revizyon karşılaştırma/geri alma; PNG, sprite sheet JSON, 9-slice manifesti.
- Apache-2.0, yerel; Node.js ve Chromium gerekiyor. 2 yıldız.
- **Sınırlar:** GPT Image akışı yok; raster illüstrasyon üretimi için eşdeğer değil.
- **Ders:** Görsel üzerinde geri bildirim ve okunabilirlik/palet denetimleri.

#### 3. İkinci öncelik: doğrulanmış, daha dar veya farklı modelli uygulamalar

##### 3.1 Codex hesabıyla ilişkili

| Ürün | Doğrulanan kapsam | Platform ve sınır |
| --- | --- | --- |
| [Sprite Maker — tlanfk](https://github.com/tlanfk/sprite-maker) | Codex ile 8 yön ve animasyon, piksel ızgarası onarımı, ayak hizalama, renk varyantı, geçmeyen kareyi dışa aktarmayan denetim (R) | Yerel web; geliştirici Windows 11'de kullanmış, macOS/Linux denenmemiş. Pixel art odaklı, MIT. Listedeki diğer "sprite-maker" ile farklı. Animasyon kalite kontrolü için incelenmeye değer |
| [Game Asset Workshop / 管理工坊](https://github.com/Roya2333/Game-Asset-Workshop) | Dünya/karakter/eşya tabloları, bağlama dayalı üretim, aday onayı, sürümler, UI katmanları ve PSD, yerel proje dosyaları (R) | Windows; Codex masaüstü eklentisi, bağımsız uygulama değil. Erken erişim, lisans yok. Proje bağlamı modeli güçlü |
| [PixLab Desktop](https://github.com/DAT1305/pixlab) | Pixel art dönüştürme, sheet kesme/hizalama, metin/referanstan animasyon, GIF (R); depoda Codex kurulum paketleri | macOS arm64 ve Windows paketleri; MIT; son sürüm v0.1.5 (Mayıs 2026). "Ekran evcil hayvanı" odağı var; Codex bağlantı yöntemi ayrıntılı doğrulanmadı |
| [Pixel Atelier](https://github.com/jinxingtaire/pixel-atelier) | Referanstan sekiz hareket, kare süresi/konum düzenleme, aday karşılaştırma, GIF/atlas (R) | Yerel web; üretim için Codex CLI; MIT; yalnız karakter animasyonu |
| [PixelAssetWorkspace](https://github.com/jiwoo7158/PixelAssetWorkspace) | Codex ile ikon, karakter, VFX için hazır açık kaynak araçları bir araya getiren çalışma klasörü (R) | Windows/VS Code; uygulama arayüzü değil, 2 commit, lisans yok |

##### 3.2 API anahtarı, başka ajan veya yerel işlem

| Ürün | Neden ilgili? | Platform ve sınır |
| --- | --- | --- |
| [PerfectPixel](https://github.com/gykim80/perfectpixel-studio) ([site](https://pp.andrew-ai.app/)) | Tek tanımdan 8 yön ve 100+ hareket, kare kalite hattı; yaklaşık 640 yıldız, MIT (R, S) | Wails masaüstü, GitHub sürümü yok; Gemini/OpenRouter/fal/BytePlus anahtarı; son güncelleme Haziran 2026 |
| [Wombo — AI Game Studio](https://github.com/acatovic/ai-game-studio) | Yerel projeler, dört açı karakter, PNG/Aseprite animasyon, ses; yaklaşık 200 yıldız, MIT (R). [Show HN](https://news.ycombinator.com/item?id=48260339) | Yerel web; OpenRouter ve ElevenLabs anahtarı |
| [AI Game Workbench](https://github.com/kazusa000/ai_game_workbench) | HD ve pixel karakter animasyon akışları, Godot çıktısı; MIT (R) | Windows odaklı; API anahtarı; son güncelleme Haziran 2026. Başlatıcı varsayılan olarak **Cloudflare ile herkese açık tünel** açıyor; denenirken dikkat |
| [Game Assets Maker](https://github.com/hyhy111/game-assets-maker) | Videodan şeffaf kare, yerel arka plan silme/hizalama, karakter-hareket organizasyonu; MIT (R) | macOS arm64 ve Windows (macOS paketi imzasız); AI üretimi ForFuner/Volcengine |
| [AssetsCraft](https://github.com/P3droSoares/assetscraft) | Kendi Claude aboneliğiyle sprite, tileset, animasyon; projedeki PNG'lerden stil; sürümler (R) | Windows/Linux; macOS yok; pikselleri Claude çiziyor, görsel modeli değil |
| [PixelForge AI](https://github.com/Suturobery/pixelforge-ai) | Pixel art, karo, VFX editörü; mevcut Codex/Claude vb. ajanı MCP ile aynı tuvale bağlama (R) | macOS arm64, Windows, Linux; AGPL-3.0, 0 yıldız, çok yeni. Daha önce listelenen pixel-2d.com "PixelForge" ile farklı |
| [LumeArt](https://github.com/ricardoalmira89/lumeart) | Pixel + vektör + iskelet animasyonu editörü, görünür ajan çizimi, sürümler, Godot çıktısı (R) | Claude aboneliği veya API anahtarı. README indirme paketlerini sayıyor ama GitHub'da yayımlanmış sürüm görünmedi |
| [Pixelbolt](https://github.com/skulitom/Pixelbolt) | Düzenlenebilir JSON tariflerle deterministik sprite/VFX, yerel stüdyo, MCP; MIT (R) | Görsel modeli kullanmıyor; ağırlıkla pixel VFX |
| [Rigby2D](https://github.com/jaisurya-dev-art/rigby2d) | Katmanlı PSD'den otomatik rig, mesh, IK; motor runtime'ları ve MCP (R) | Windows/macOS/Linux ve tarayıcı; üretici değil, düzenleme/animasyon referansı |
| [Sprite Foundry](https://github.com/wangzane355-cmyk/sprite-foundry) | İkon/prop kütüphanesi (SQLite), aday seçimi, pivot ve Unity `.meta` çıktısı (R) | Windows; uygulama içi üretim API anahtarıyla, Codex yalnız skill ile görsel aktarıyor; lisans yok |
| [Spriteloom](https://vkarach.itch.io/spriteloom) | Aseprite içinde yerel üretim, talimatla düzenleme, inpaint; Apache-2.0 (S) | Windows + NVIDIA GPU; eklenti |

##### 3.3 Web tabanlı yeni rakipler

Yerel masaüstü veya kişisel Codex hesabı koşulunu karşıladıkları doğrulanmadı.

- [StudioSprite](https://studiosprite.com/): "project DNA" ile stil kilidi, proje/kütüphane, editör ve animatör, motor çıktıları; kredi modeli (S). Proje bağlamı arayüzü için incelenebilir.
- [SpriteMaker](https://www.spritemaker.ai/): sprite, sheet, 3D, müzik ve ses; uygulama içi veya MCP (S; sayfadan yalnız kısa açıklama alınabildi).
- [Sorceress](https://sorceress.games/): sprite, tileset, 3D, ses ve ajanlı oyun motorunu kapsayan tarayıcı paketi (S).
- [Hammermind](https://hammermind.com): karakter, sheet, ikon, HUD, tileset, parallax ve ses; MCP/REST, asset başı ücret (S). Editör/kütüphane doğrulanmadı.

#### 4. Takip listesi: spekülatif, erişilemeyen veya henüz çıkmamış

| Aday | Durum |
| --- | --- |
| Glob | [Resmî sayfa](https://soulnassim.github.io/Glob-Game-Forge/) Codex/Claude oturumuyla çalışan macOS/Windows 2D+3D asset stüdyosunu, stil dokümanını ve asset indeksini anlatıyor. Sayfanın bağladığı `SoulNassim/Glob-Game-Forge` deposu ve macOS indirme bağlantısı 404 verdi. [Başka hesaptaki depo](https://github.com/cpntodd/Glob-Game-Forge) aynı metni içeriyor; resmîliği doğrulanamadı, oradan ikili dosya indirilmemeli. Takip turunda resmî siteye tekrar ulaşılamadı, kaynak depo yine 404 verdi. Erişim düzelirse kısa listeye adaydır |
| [Trexel](https://trexel.app/) | PixiEditor ekibinin oyun görsellerine özel masaüstü 2D paketi; beta 2027. İncelenen kaynaklarda AI üretimi belirtilmiyor. Editör kapsamı için izlenmeli |
| Pixelwright | Product Hunt erişimi önceki turda 403 verdi; takip turunda [resmî site](https://pixelwright.app/) ve [MCP bağlantı kılavuzu](https://pixelwright.app/connect/) bulundu. Pixel-perfect çizim, palet rampaları, onion skin, rig, izometrik/hex tile ve motor dışa aktarımı; kullanıcı ajanı MCP üzerinden düzenlenebilir piksel/katman çizimi yapıyor. GPT Image raster üreticisiyle aynı yaklaşım değil. Ana referans listesine dahil edilmedi; uygulama çalıştırılmadı |
| SpriteKiln | Arama sonucunda yerel-öncelikli stüdyo olarak göründü; [belirtilen depo](https://github.com/SeaLeee/spritekiln) takip turunda da 404 verdi. Yeni birincil kaynak bulunamadı |
| [pixel-asset-maker](https://github.com/Mugen0619/pixel-asset-maker) | README gereksinimlerin henüz belirlendiği erken aşamayı anlatıyor |

#### 5. Komşu araçlar (doğrudan eşdeğer değil)

- Codex/ajan skill'leri: [gpt-image-game-assets](https://github.com/Harrison0223-svg/gpt-image-game-assets) (tarifler ve kare inceleme araçları), [ref2game](https://github.com/studioigor/ref2game) (tek referanstan oynanabilir prototip).
- Geniş oyun ajanları: [Noobi.ai](https://github.com/Innate-Labs/Noobi.ai) (macOS, Codex App Server, lisans yok), [DSH Game Studio](https://github.com/ZSeven-W/dsh-game-studio), [KUMODeck Game Studio](https://github.com/kumodeck/game-studio) (asset yerleşim editörü).
- Genel GPT Image çalışma alanları: [gpt-image-2-skill](https://github.com/Wangnov/gpt-image-2-skill) (imzalı macOS uygulaması dahil; kimlik yöntemi için 1. bölüme bakın), [ima2-gen](https://github.com/lidge-ai/ima2-gen/wiki), [infinite-canvas](https://github.com/basketikun/infinite-canvas). Son ikisi ayrıntılı doğrulanmadı.

#### 6. GameArtCraft için çıkarımlar

- Codex hesabıyla oyun görseli üretimi artık ayırt edici tek başına özellik sayılmamalı: bu turda Asset Forge, OhMyGame, Game-Workbench ve Game Art Studio'da örnekleri bulundu.
- İncelenen adaylar arasında **geniş 2D kapsamı, gerçek katmanlı editör, konu/sürüm temelli proje hafızası ve cilalı yerel masaüstü deneyimini birlikte** sunduğu doğrulanan ürün görülmedi. Bu, taranan örnekle sınırlı bir hipotezdir; uygulamalı test gerekir.
- Örnek alınabilecek parçalar: Asset Forge'dan konu kataloğu ve yön/hareket kapsaması; Open Game Studio'dan sürüm sabitleme; Gesso'dan görsel üstü geri bildirim; Game Art Studio'dan 9-slice, buton durumları ve pivot; Sprite Maker'dan otomatik kare denetimi; AI Art Engine'den UI katman ayırma.
- Önerilen deneme sırası (aynı brief ile karakter, prop, UI, VFX, arka plan): Asset Forge → OhMyGame → Game-Workbench → Game Art Studio. İmzasız ve çok yeni paketler yalıtılmış ortamda veya kaynaktan derlenerek denenmeli.
- En acil açık soru 1. bölümdeki OpenAI koşuludur.

#### 7. Tarama kapsamı ve sınırlamalar

| Kaynak | Yapılan / sonuç |
| --- | --- |
| GitHub | API ile Codex, ChatGPT, sprite, tileset, VFX, asset studio, Tauri/Electron kombinasyonları ve Çince/Japonca/Korece sorgular; seçilen depoların README, sürüm ve bir kısmının kaynak dosyaları okundu. En verimli kaynak buydu |
| Web, İngilizce dışı | Çince, Japonca, Korece, İspanyolca, Fransızca, Portekizce, Rusça aramalar |
| Reddit | Arama indeksinden bu turda ilgili yeni geliştirici başlığı bulunamadı; doğrudan JSON erişimi 403 ile engellendi |
| X | Kamusal indekste ürün doğrulamaya yetecek yeni duyuru bulunamadı. X taranmış sayılmamalı |
| Hacker News | Algolia API'de "Show HN" aramaları; Wombo ve Hammermind görüldü |
| Product Hunt | Arama indeksi; denenen doğrudan sayfa 403 |
| itch.io | Arama indeksi ve seçili ürün sayfaları |
| YouTube | Adaylar için doğrulayıcı video bulunamadı |
| Resmî dokümanlar | OpenAI app-server ve Sign in with ChatGPT sayfaları doğrudan okundu |

Tarama kapsamlı ama tüketici değildir; özellikle kapalı topluluklar, Discord, Bilibili/Zhihu içerikleri ve indekslenmemiş paylaşımlar eksik olabilir. Büyük ölçüde geliştirici beyanına dayanıldığı için çıktı kalitesi, kararlılık, güvenlik ve lisans uygunluğu ayrıca doğrulanmalı.
