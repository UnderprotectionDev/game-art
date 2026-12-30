# AI erişimi — tamamlanan teknik deneyler

## Amaç

Ürünün dayandığı AI yolunun çalıştığını kanıtlamak: GameArtCraft, kullanıcının Mac'teki kendi Codex oturumunu programdan çalıştırarak, API anahtarı olmadan GPT Image ile görsel üretebilmeli ve bu kullanım OpenAI kullanım koşullarına uygun olmalı. Teknik doğrulama [MVP](../prd/mvp-01-single-image-production.md) geliştirmesinin temelidir; yerel geliştirme için güncel karar [Kullanım izni](#kullanım-izni) bölümündedir.

## Kapsam

- Codex'i programdan çalıştırma yolunun seçilmesi: `codex exec`, Codex SDK veya `codex app-server`.
- Seçilen yolla üç işlemin denenmesi: metinden görsel, referans görselden üretim ve prompt ile düzenleme.
- Hata durumlarının denenmesi: Codex kurulu değil, oturum kapalı, görsel aracı kullanılamıyor.
- Codex üzerinden erişilebilen kontrollerin belirlenmesi: kalite seviyesi, maske, çözünürlük, şeffaf arka plan, ara görseller, aday sayısı ve seed.
- MVP 2 için aynı istekte karakter ve poz görsellerini ayrı girdiler olarak dene. Gönderilen girdileri ve sonuçta şövalyenin ayırt edici özellikleriyle istenen pozun birlikte korunup korunmadığını kaydet. Çoklu referans deneyi MVP geçişini belirlemez.
- Denemeler geliştiricinin kendi ChatGPT hesabıyla yapılır.

## Tarihsel doğrulama ölçütleri

Deney sırasında kullanılan doğrulama ölçütleri:

- [x] Seçilen yolla, API anahtarı olmadan, Git deposu olmayan sıradan bir klasöre okunabilir bir PNG üretilir.
- [x] Aynı yolla referans görselden üretim ve prompt ile düzenleme çalışır.
- [x] Oturum kapalıyken kullanıcı uygulanabilir bir hata mesajı ve yönlendirme görür.
- [x] Seçilen yol ve Codex üzerinden erişilebilen kontrollerin listesi yazılı olarak kaydedilir.
- [ ] Bu kullanımın OpenAI kullanım koşullarına uygunluğu **olumlu** sonuçlanır. O tarihte olumsuz veya belirsiz sonuç, MVP'ye geçişi durduruyordu.

Dört aday ayrı isteklerle üretilebiliyorsa tek istekte birden fazla aday üretme desteği önkoşul değildir.

## Tarihsel sonuç (2 Aralık 2026)

**02.12.2026 — Teknik spike tamamlandı, NO-GO.** Ürün için teknik tercih yerel `codex app-server` (stdio JSON-RPC); kurulu CLI binary’si süreç başlatma, sürüm ve oturum tanılaması için kullanılır. Exec ve SDK karşılaştırma yollarıdır. İlk dört teknik ölçüt sağlandı; ürünün abonelik temelli erişim izni belirsiz olduğundan beşinci koşul açık. Yedi değerlendirme ticket’ı tamamlandı; deney fazı arşivlendi, MVP başlamadı. Ürün gereksinimleri doğrudan ilgili MVP/MVP 2 spec ve ticket’larına aktarıldı.

- **Geçilseydi:** [MVP](../prd/mvp-01-single-image-production.md) geliştirmesine başlanacaktı. Kaydedilen kontrol listesi MVP'deki yetenek listesinin (GEN-016) temelidir. Native kalite/maske/ara görsel koşulları ile yerel alternatiflerin zorunlu ürün kabulü [MVP 3 kapsamı](../prd/mvp-03-art-production-and-editing.md#kapsam) ve [son bütünleşik kabul](../prd/mvp-05-automation-and-delivery.md#ek-kabul-ölçütleri) içinde ayrılır.
- **Geçilemedi:** [AI erişim riski](../prd/open-decisions.md#risk) açık kaldı. Ayrı Images API anahtarı, abonelikle verilen API kredisi dahil, kullanıcı kararıyla seçilmedi. Bu nedenle o tarihte MVP’ye geçilmedi.

## Bilinen bulgular

- Codex CLI'ye ChatGPT hesabıyla giriş yapılabiliyor (`codex login`); API anahtarı gerekmiyor. [Kaynak](https://developers.openai.com/codex/auth)
- Codex'in yerleşik görsel aracı API anahtarı olmadan çalışıyor, ancak bazı oturumlarda kullanılamayabiliyor. Görsel üretimi genel Codex kullanım limitinden düşüyor. [Kaynak](https://learn.chatgpt.com/docs/image-generation)
- OpenAI'nin üçüncü taraf uygulamalar için sunduğu "Sign in with ChatGPT" yolu şu an görsel üretimini desteklemiyor. [Kaynak](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)
- Codex'i MCP sunucusu olarak çalıştıran arayüz kaldırıldı. [Kaynak](https://developers.openai.com/codex/mcp-server)
- `codex exec`, Codex SDK ve `codex app-server` belgelenmiş programatik arayüzlerdir. [Kaynak](https://developers.openai.com/codex/noninteractive)
- Images API ile Codex'in yerleşik görsel aracı ayrı yüzeylerdir. 32×32 ve 64×64 hedefler yerelde hazırlanır; kesin kaynak ölçüsü, kalite, native maske, gerçek ara kare ve seed App-server'da doğrulanmadı. Gerçek alfa ve referans desteklendi. API’nin kendi parametreleri App-server’a aktarılmaz. [Kaynak](https://developers.openai.com/api/docs/guides/image-generation)

## Sağlayıcı sözleşmesi

Seçilen teknik yol, Rust'ın yönettiği yerel Codex App-server (stdio JSON-RPC). 0.172.0 ve 0.173.0 ile gerçek PNG, referans, prompt edit ve hata durumları sınandı. Exec, TypeScript SDK ve doğrudan Unix WebSocket karşılaştırıldı; SDK ek bağımlılığı ve ayrı taşıma yüzeyi gerekmez. [App-server protokolü](https://learn.chatgpt.com/docs/app-server).

| Kabiliyet | Sonuç | Ürün davranışı |
| --- | --- | --- |
| Metin, tek referans, prompt edit | Destekleniyor | Yeni aday, değişmez Source |
| İki ayrı karakter/poz referansı | Destekleniyor; tek örnekte kimlik ve poz birlikte korundu | Roller ve girdi hash'leri kayıtlı; görsel onay, tek referans yedeği |
| Saydam arka plan | Destekleniyor | Gerçek RGBA alfa decode; opak/gürültülü sonuç yerel temizleme veya inceleme |
| Dört aday | Dört ayrı istek; tek istekte native n doğrulanmadı | Candidate Slot başına bağımsız sonuç, yalnız başarısız sırayı tekrar dene |
| Native quality / exact source size | Desteklenmiyor, auto | Normal üretim; hedef ölçü ve kalite iyileştirme yerel |
| Native mask / partial_images | Desteklenmiyor | Yerel maskeli birleştirme; gerçek iş/araç olayları ve final PNG |
| Metin turn + outputSchema | Yapılandırılmış metin çıktısı deneyde doğrulandı, imageGeneration değildir | Üyelik kotasına tabi; glif şeması yerelde doğrulanır, geçersiz veya desteklenmeyen çıktı başarısız, otomatik yeniden gönderim yok |
| Kullanım limiti | account/rateLimits/read yanıtı ve account/rateLimits/updated bildirimi deney kayıtlarında gözlendi | Gerçek limit ve varsa reset zamanı; bilinmeyen zaman tahmin edilmez |
| AI seed / negatif prompt | Ayrı native alan doğrulanmadı | Saklanan PNG ve yerel seed; istenmeyen öğeler prompt metni |

Kurulu Codex CLI 0.179.0’ın ürettiği `ModelProviderCapabilitiesReadResponse` şemasında yalnız `imageGeneration` ve `webSearch` yer alır. Adaptör uzantısı olarak gelen pozitif tam sayı `referenceLimit` yalnız doğrulanmış iki referans sınırını düşürebilir. Alan yoksa, geçersizse veya daha yüksek kapasite bildirirse doğrulanmış sınır kullanılır. Turn hazırlığında daha düşük sınır gözlenirse kabul edilmiş seçim gönderilmeden iş günlüğüne başarısız deneme yazılır. Yeni istek için kullanıcı gönderilecek referansı seçer.

0.173.0 araç sözleşmesinde quality ve size auto; seed, mask ve partial alanı yok ([resmî yayımlanmış kaynak](https://github.com/openai/codex/blob/rust-v0.173.0/codex-rs/ext/image-generation/src/tool.rs)). Başarılı kimlik doğrulaması veya genel capability her turn'de görsel aracı garantilemez. Doğrulanmış PNG, imageGeneration bitişinde atomik saklanır; turn terminal durumu ayrı. Dört gerçek adayın biri PNG oluştuktan sonra turn timeout oldu; tam başarı sayılmaz. Sınırlı bekleme ve belgelenmiş iptal, otomatik yeni AI isteği yok.

## Kalıcı teknik sonuçlar

Aşağıdaki bağlantılar deney fazı değil, ürünün doğrudan uygulanacak spec'leridir. Örneklerde çalışmak tüm asset türlerinin otomatik semantik doğruluğu veya ürün kabulü anlamına gelmez.

| Yetenek | Yöntem ve sınır | Ürün spec'i |
| --- | --- | --- |
| Pixel art 16/32/64/128 hedef | Kaynak ölçüsü ayrı; guide, grid pitch/phase, palet/alfa, exact ölçü; belirsizde manuel. Nearest tam sayı büyütme, yapay detay yok | [Grid](../specs/mvp-01-single-image-production/10-pixel-grid-scaling/spec.md), [aday inceleme](../specs/mvp-01-single-image-production/12-target-size-candidate-review/spec.md) |
| HD / kalite | Yerel oran korumalı ölçek, isteğe bağlı ücretsiz SR + kaynak-sadakati; gerçek 2K/4K teslim, native çözünürlük değil | [HD](../specs/mvp-01-single-image-production/20-hd-art/spec.md), [büyütme](../specs/mvp-03-art-production-and-editing/59-ai-image-edits/spec.md) |
| Seed / tekrar | 25/25 yerel PNG aynı seed+source+mask+tarif ile birebir; farklı örnek seed 25/25 farklı; aynı AI prompt/seed isteğinde iki farklı çıktı | [Renk varyantı](../specs/mvp-01-single-image-production/15-palette-color-tools/spec.md), [ayar tekrarı](../specs/mvp-04-project-memory-and-library/75-reuse-generation-settings/spec.md) |
| Karakter ve animasyon | Sheet-first, hedefli kare/yön, ortak palet/pivot/ayak, tam/ölçekli/kısmi piksel kilidi; 8 yön zıplama 24 yeni keypose, 40 playback hücresi. Her yeni poz/kimlik onayı | [Animasyon](../specs/mvp-02-godot-game-assets/22-animation-generation/spec.md), [yönler](../specs/mvp-02-godot-game-assets/33-multi-direction/spec.md) |
| Seamless ve UI | İki doku, 32 tile, 512 uyumlu kenar exact; iki UI ölçüsünde 4 köşe exact; genelleme ve estetik onay | [Terrain](../specs/mvp-02-godot-game-assets/28-terrain-transitions/spec.md), [nine-slice](../specs/mvp-02-godot-game-assets/36-nine-slice/spec.md) |
| VFX | Kısmi alfa, iki zemin/matte temizleme; tek nesne binary alfa genellenmez | [VFX](../specs/mvp-02-godot-game-assets/39-vfx/spec.md) |
| Katman ve dilimleme | Görünür ownership, marker/core + elle düzeltme; kontrollü aynı renk temas %99,98, overlap %96,64, review sonrası %100; gizli piksel geri gelmez | [Katman](../specs/mvp-03-art-production-and-editing/54-layer-separation/spec.md), [dilimleme](../specs/mvp-03-art-production-and-editing/64-irregular-sheet-slicing/spec.md) |
| Maske | Hizalanmış edit, yerel RGB-only gradyan; 64×64, 629 seçili piksel, dışı/alfa exact, sınır delta hata ~%37,6 azalma. Native değil, semantik onay | [Maske](../specs/mvp-03-art-production-and-editing/58-masked-edit/spec.md) |
| Özgün pixel font | AI metin bitmap glif + yerel atlas/aksan/kerning; 107 glif, 288 çift, Godot 7 metin ölçüsü eşit; kullanıcı onayı | [Font](../specs/mvp-03-art-production-and-editing/53-pixel-font/spec.md) |
| Godot 4 | 4.7.2 gerçek import/save/reload, sekiz yön playback, TileSet, Theme, font ve VFX; ürün alt sürüm sınırı ayrı | [Motor teslimi](../specs/mvp-02-godot-game-assets/26-godot-clip/spec.md) |

64×64 pixel art öncelikli olmakla birlikte diğer 2D sanat türleri ve HD kapsamı korunur. Native 2K/4K, kalite, seed ve partial gereksinim değil. Teknik spike 140/140 otomatik test başarılı; prototip kodu ve ham kanıtlar ürün reposuna dahil edilmedi. Ham deney kanıtlarının geliştirme makinesinde arşiv kopyası vardır; bu depo üzerinden taşınabilir kanıt olarak sunulmaz. Buradaki tarihli sonuçlar teknik karar özetidir; ürün kabulünde yeni, proje ile taşınabilir kanıt kaydedilir. Ürün ticket'larının kabulü kendi aşamasında yapılır.

## Kullanım izni

**05.12.2026 — Yerel MVP geliştirmesi onaylandı (GO).** Ürün sahibinin güncel kararıdır ve önceki yerel geliştirme engelinin yerini alır.

**Dağıtım kapalı.** Yerel geliştirme onayı dağıtımı kapsamaz. Dağıtılacak ürünün abonelikteki görsel aracını kullanma izni doğrulanmadı. Aşağıdaki değerlendirme bu konuda geçerliliğini korur.

## Tarihsel kullanım koşulları değerlendirmesi

**02.12.2026 tarihli değerlendirme: BELİRSİZ / NO-GO.** Kişisel spike teknik olarak çalıştı; yeni üçüncü taraf ürününün abonelikteki yerleşik görsel aracı sürekli kullanma izni doğrulanmadı. [OpenAI kullanım koşulları](https://openai.com/policies/terms-of-use/), [Service Terms](https://openai.com/policies/service-terms/), [App-server auth](https://learn.chatgpt.com/docs/app-server#auth-endpoints) ve [SIWC sınırlamaları](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) ayrı değerlendirildi. Mevcut yerel/açık kaynak uygulamaların geçiş bilgisi yeni ürün izni değildir; ticari/barındırılan app-server auth yolu izinli değil, SIWC önizlemesinde image generation desteklenmiyor. O tarihteki ürün kararı izin netleşmeden ürün bağlantısını, dağıtımı ve MVP geliştirmesini engelliyordu. Sağlayıcıdan bağımsız [başlangıç kurulumu](../tech-stack.md#başlangıç-kurulum-envanteri) o kapının dışında kalmıştı; bu hazırlık kullanım izni veya MVP kabulü sayılmaz. Tarihli değerlendirme hukuki görüş değildir.

**Seçilmeyen alternatif — API kredisi:** Uygun Pro/Business aboneliklerinde ayrı Images API kredisi [belgelenmiştir](https://developers.openai.com/api/docs/guides/chatgpt-api-credits); hesap uygunluğu/bakiye doğrulanmadı, ayrı API anahtarı gerekir, kullanıcı seçmedi. 02.12.2026 hesaplayıcı tahmini: High 816×816 tek çıktı 300 prompt token ile ~$0,04758 (~2.101 / $100); High 1024×1024 sheet ~$0,05418 (~1.845 sheet, 16 hücreyle teorik 29.520 sprite). 64×64 native API çıkışı yok, referans/tekrar/partial ve kusurlu hücre toplamı azaltır. Tarihli tahmin, ürün maliyet garantisi veya API çağrısı değildir.
