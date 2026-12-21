# Design System

Paper'da üç kanonik sayfa: **DS · Logo**, **DS · Foundations**, **DS · Components**. Aşağıdaki Patterns maddeleri ayrı sayfa değil; DS · Components içindeki **Components · Production + library** ve **Components · Editor + import** artboard'larında çizilir. Ürün ekranları bunları instance olarak kullanır. Kaynak: [vizyon](../../prd/vision.md), [PRD 1](../../prd/mvp-01-single-image-production.md), [domain dili](../../../GLOSSARY.md), [teknoloji yığını](../../tech-stack.md).

Önerilen yön: oyun görseli odakta, teknik sonuçlar okunur, araçlar erişilebilir bir masaüstü üretim stüdyosu. Görsel inceleme alanı ürün kromundan ayrılır; kullanıcı pixel art'ı gerçek boyutta görürken büyük Source'u da inceleyebilir. AI bir araçtır, çalışma alanının kendisi değildir. Kütüphaneyi dashboard widget'larına, her durumu tek skora veya editörü sohbet arayüzüne dönüştürme.

## DS.0 · Paper kararları

Aşağıdaki tabloda kesinleşen seçimler kaydedilir; TBD olan görsel/yerleşim kararları henüz seçilmiş token değildir. Design System doğrudan Paper’da çizilmeye başlanır; seçenekler çizim sırasında kullanıcıyla değerlendirilir ve seçilen değerler bu tabloya işlenir. Ürün davranışına ilişkin açık seçimler de ilgili ekran çizilirken ele alınır. Mevcut fonksiyonel tasarım kısıtları sonraki bölümlerde bağlayıcı kaynaklara dayanır.

| Karar | İncelenecek kapsam | Seçim |
| --- | --- | --- |
| Marka ve görsel yön | Logo, uygulama ikonu, mood, arayüz/görsel denge | Logo: Nib — Workbench Animation Controls (20), [SVG](../assets/game-art-craft-logo.svg). Diğer marka kararları: TBD |
| Tema | Light/dark kapsamı, varsayılan tema, canvas zemini bağımsızlığı | Tek koyu tema; light tema yok (Paper **Foundations · Color**: "One dark theme … no light theme"). `packages/ui` globals.css yalnız bu temayı tanımlar. Canvas zemini (checker Dark/Mid/Light) UI temasından bağımsız. |
| Renk | Surface, text, border, accent, selection, semantic feedback | TBD |
| Tipografi | UI, yoğun tablo, ölçü/kimlik için mono/tabular; dil ve uzun metin | **Mitr** — başlık ve UI (`--font-heading`, `--font-sans`); **Atkinson Hyperlegible Mono** — ölçü, kimlik ve kısayol (`--font-mono`). İki aile de Türkçe ve İngilizce destekli, SIL OFL 1.1. |
| Spacing & density | Toolbar, sidebar, inspector, galeri, form, yoğunluk ölçeği | TBD |
| Pencere ve navigasyon | Native titlebar, navigasyon şekli, tab/panel, dar pencere ölçüleri | TBD |
| Shape & icons | Radius, border, elevation, ikon ailesi/stroke | Lucide React; radius, elevation ve stroke değerleri Paper’da seçilir. |
| Görsel alanı | Checkerboard ölçüsü, zemin tonları, grid/selection overlay, thumbnail/fit | TBD |
| Kontroller | Slider + sayısal giriş, zoom, renk seçici, kısayol tuşları | TBD |
| Hareket | Pending, geçiş, reduced motion; canvas güncellemesinde dikkat dağıtmama | Paper **Foundations · Motion**: sonlu UI geçişleri 120 ms; reduced motion durumunda spinner dahil animasyon ve geçiş yok, pending metinle anlaşılır kalır. |
| Metin | UI dili, hata/eylem kopyası, tarih, ölçü ve yol biçimi | Veri biçimi: Paper **Foundations · Data formatting**. Değerler mono; ölçü `32 × 32 px`, tam sayı zoom `2×` (yüzde yalnız tam sayı olmayan fit), koordinat `X 12 · Y 8`. Renk `#F0743A` / `RGBA 240 116 58 / 100%`; sayı `1,024`; dosya boyutu 1000 tabanlı, KB üstü tek ondalık (`48.2 KB`). Okunur kimlik (`A-01/R2`, `J-104 · S3`) kısaltılmaz; hash ilk 6 + son 6, uint64 seed tam; yol `~` ile ve ortadan kısaltılır; uzun prompt 2 satır + genişlet. Kısaltılan değer hover'da tam görünür, tam kopyalanır. Tarih İngilizce biçim, yerel saat dilimi, 24 saat (`Dec 4, 2026 · 14:32`, date-fns); göreli zaman yalnız son 24 saatte, tam değer hover'da. Süre `120 ms` / `2.04 s` / `1 min 12 s`. Sıfır `0`, bilinmiyor `—`, uygulanamaz "Doesn't apply" (nötr), başarısız danger durumu + sonraki adım. UI dili ve hata/eylem kopyası: TBD |

Paper ile kod eşleşmesi için kesinleşen ek kararlar:

- Chart serisi: Teal → Violet → Yellow → Red (Olive kullanılmaz).
- Genel ikonlu ikincil eylem tek Utility yüzüdür; iki parçalı Forge yalnız belirlenmiş domain eylemlerindedir.
- Paper Simple Select kısa statik listeler için Base UI Select kullanır: 40px well ve her tarayıcıda aynı Select menü malzemesi. Gerçek Native Select yalnız platform picker davranışının özellikle gerektiği durumlar için registry bileşeni olarak korunur; Paper arayüzlerinde kullanılmaz.
- Klavye odağı normalde dışta 2px yüzey boşluğu + 2px beyaz ring; tam genişlik Accordion satırlarında 2px iç beyaz ring istisnası.
- Data Table durum sayacı aktif durum filtresi sayısıdır (başlangıçta 0); seçim sayısı ayrı gösterilir.

## Foundations

### DS.1 · Color roles & surfaces
- [ ] UI zemin, yükseltilmiş yüzey, foreground, muted, border, accent, selected, focus ring, destructive; gerçek örnek input ve satır.
- [ ] Success / warning / error / info / pending / unavailable; ikon + metin + renk. AI unavailable ile proje yazma engeli görsel olarak ayırt edilir.
- [ ] Canvas checkerboard, açık/koyu inceleme zemini, grid çizgisi, seçim ve etkilenen piksel overlay'i; asset renkleri UI semantik renklerinden bağımsız. Checkerboard, grid ve overlay PNG'ye yazılmaz.
- [ ] Kontrast örnekleri; palet swatch'ları yalnız renk değil hex/erişilebilir ad taşır.

### DS.2 · Typography & data

Seçilen tipografi: Mitr 400 gövde (15/24), 500 kompakt bölüm başlığı (20/28), 600 sayfa başlığı (34/40), metrik (64/72), alt başlık ve birincil eylem; 700 yalnız güçlü dokümantasyon başlıkları ve gerektiğinde vurgu. Başlıklarda doğal harf aralığı kullanılır. Atkinson Hyperlegible Mono 400–500, 14px teknik değerler ve 12px kısayol/caption. Yerel fontlar ortak UI stilinden yüklenir; Storybook, web ve masaüstü aynı font token'larını kullanır. Fontlar ürünün ürettiği oyun görsellerine dayatılmaz.

- [ ] Window/page heading, section, label, body, caption, badge, monospace metadata ve kısayol.
- [x] `32 × 32 px`, X/Y, %, RGBA, uzun prompt, dosya yolu, kimlik/hash, uint64 seed; kısaltılan değer tam okunabilir/kopyalanabilir.
- [x] "Source size", "Target size", "Actual size", "Zoom" ayrı etiket; bilinmiyor ile sıfır, uygulanamaz ile başarısız ayrı.

### DS.3 · Layout & input
- [ ] 1440 ve dar masaüstü pencere; gerçek canvas alanı, scroll, panel ayırıcı, yoğun tablo ve büyük HD görsel.
- [ ] Pencere küçülünce kritik kimlik/işlem/zoom korunur; gerekirse inspector açılabilir panel olur. 1:1 kendiliğinden fit'e dönüşmez.
- [ ] Görünür klavye odağı, native macOS menü/diyalog ve pointer hedefleri, metin girişinde kısayol çakışması yok. Tab sırası, Escape ve odak iadesi.
- [ ] Radius, elevation, overlay seviyeleri, ikonlu/yalnız ikonlu kontrol, tooltip ve erişilebilir ad; motion ve reduced motion.

## Components

### DS.4 · Actions & forms
Paper ve shadcn/ui ortak Button tanımı: Primary, Secondary (Utility), Quiet ve Destructive yüzlerinde 1 px koyu çerçeve (pixel-edge), 7 px köşe, 1 px üst ışık ve role göre renklendirilen 2 px alt iç gölge kullanılır. Basıldığında alt gölge 1 px olur. Klavye odağı çerçevenin dışında görünür. Disabled durumunda çerçeve kalır ve iç gölgeler kalkar. Ghost ve Link metin eylemleridir.

Materials örneklerindeki Raised, Quiet, Recessed, Active nav row, Nav chip, Editor selection ve Menu aynı 1 px pixel-edge çerçeveyi kullanır. Recessed iç gölgesini, Menu 4 px dış gölgesini korur. Birleşik düğmelerde dış köşe 7 px, iç köşe düzdür ve eylemler arasında tek 1 px çizgi bulunur.

- [ ] Button (primary, secondary, quiet, destructive, icon), Input, Textarea, Select, Checkbox/Switch, Radio, number field, Slider, swatch picker.
- [ ] Default, hover, pressed, selected, focus, disabled (neden + çözüm), invalid, pending. Renk/seçim yalnız renkle belirtilmez.
- [ ] Ölçü W×H ve oran/pad/crop; read-only gerçek ölçü ile düzenlenebilir hedef; min/max/validation.
- [ ] Form label, help, inline error, Save/Cancel; bekleyen iş ile gönderilmemiş form farklı.

### DS.5 · Navigation & layers
- [ ] Navigation item, header/breadcrumb, tabs/segmented control, menu, tooltip, popover, dialog, resizable separator.
- [ ] Proje kimliği/yol, aktif yüzey, seçili öğe, Jobs özeti, bağımsız AI durumu; kabuk [00](mvp-01-single-image-production/00-shared-shell.md).
- [ ] Sistem klasör ve dosya seçici tetikleyicisi, seçilen yol, Finder'da gösterme; sahte web upload/indir düğmesi değil.

### DS.6 · Feedback & collection
- [ ] Banner, alert, inline validation, toast, skeleton, spinner, belirli/belirsiz progress, retry, empty/no results.
- [ ] Gallery card, Candidate Slot card, job row (TanStack Table), etiket chip, filtre, arama, seçili/odaklı satır.
- [ ] Dosya/önizleme yok, decode error, yerel önizleme hesaplanıyor, onay kaydı ve export yazımı farklı.
- [ ] Teknik detay açılır alanı, kopyalanabilir hata kimliği; loglarda token/ham prompt yok.

### DS.7 · Domain identity & status components
- [ ] **Source card:** değişmez özgün görüntü, origin (AI/import), gerçek ölçü, Source ID. AI araç çıktısı ve onay önizlemesi aynı resim diye etiketlenmez.
- [ ] **Candidate card:** Candidate ID, kaynak ve amaca bağlı önceki Revision, target preview sonucu, approval pending; grid belirsizliği ayrı teknik uyarı.
- [ ] **Asset/Revision header:** Asset adı/ID, görüntülenen Revision ID, aktif Revision ayrı işaret; önceki onaylı sonuç salt okunur.
- [ ] **Export receipt:** Export ID, kaynak Asset/Revision, yol, yazıldığı andaki gerçek PNG ölçüsü ve validation sonucu (varsa hash); yeni aktif Revision veya daha sonra aynı yola yazılan dosya ile karıştırılmaz. 09.3'te bilinen yeniden teslim ilişkisi gösterilir.
- [ ] **Job/Slot/Attempt:** iş kimliği ve tamamlanmış/istenen sayısı; 05.2'nin sekiz slot durumu (başarısızlık için terminal başarı + geçersiz PNG ve kesin Attempt hatası ayrı UI varyantları), artifact durumu ve terminal sonuç ayrı; onayla durum rozeti değişmez.
- [ ] **AI Connection:** binary, protocol, session/account, image capability, network ve limit ayrı; ortak 02.1/02.2. **Project state:** açılmadı, açılıyor, yazılabilir, yazma engeli, kurtarılıyor; 01/10.
- [ ] **Style Profile / Palette:** profil seçili/kapalı, swatch'lar ve kayıtlı Palette; teknik Palette Lock ayrı toggle ve doğrulama. Stil önerisi kısıt değildir.
- [ ] **Origin / Lineage / Record:** reference revision, source/parent, Generation Record, doğrulanmış/bilinmiyor; yerel işte AI kimliği yok.

### DS.8 · Image inspection & editor controls
- [ ] Ortak viewer: kimlik + rol + gerçek ölçü, 1:1 / Fit / zoom; pixel art nearest, HD uygun görüntü örneklemesi; hedef ölçüye göre ayrı görünüm. Kanonik [06.1](mvp-01-single-image-production/06-image-editor.md#061--ortak-görsel-inceleme).
- [ ] Original / prepared-result karşılaştırması; küçük gerçek boyut inset'i büyütülmüş önizlemeye karışmaz.
- [ ] Pixel grid X/Y pitch ve phase, pad/crop, zoom grid; alpha threshold, chroma color, etkilenen alan overlay; eraser size ve Undo; palette remap / mapping row.
- [ ] Kontrollerin dirty/preview pending/applied/invalid görünümü; önizleme henüz güncel değilken veya kesin Candidate sonucu oluşmadan onay edilemez. Dirty ve kayıt modeli, 06.1 editör etkileşimi çizilirken Paper’da değerlendirilir.

## Patterns

Paper'da ayrı sayfa yok; desenler DS · Components altındaki Production + library ve Editor + import artboard'larındadır.

### DS.9 · Kimlik ve sonuç zinciri

| Rol | Arayüzde zorunlu ayrım |
| --- | --- |
| Source | Özgün PNG değişmez; gerçek ölçüsü decode'dan. |
| Target Size | Kullanıcı niyeti; fiziksel kaynak/sonuç ölçüsü değildir. |
| Candidate preview | Belirli Candidate + kaynak + uygulanan yerel ayarlar; gerçek hazırlanmış ölçü ve varsa grid uyarısı. |
| Revision | Onaylanmış ve değişmez; Candidate veya aktif revizyonla karıştırılmaz. |
| Export | Seçilmiş Revision'a bağlı yazılmış dosya; yeniden decode edilmiş actual ölçü ve doğrulama. |

- [ ] Review → Editor → Approval → Detail → Export → Reopen boyunca aynı identity header dilini örnekle. Önceki sonuç üzerinde yeni edit başlatıldığında parent Revision ve yeni Candidate görünür.
- [ ] Target değiştiğinde Source ölçüsü değişmez; 1:1 zoom değişince Target değişmez; yeni Revision eski Export'u güncellemez.
- [ ] İş başarılı/başarısız, Candidate onay bekliyor ve Revision aktif üç bağımsız eksen. PNG mevcut/turn tamamlanamadı + onaylanabilir örneği.

### DS.10 · Yerel / AI action availability
- [ ] Yerel araçlar "Local" bağlamıyla, AI Generate ve AI Edit bağlantı gereksinimiyle ayrılır (etiket/ikon Paper kararı).
- [ ] AI offline, quota lock, araç yok + yerel proje writable; proje write blocked + AI connected; worker recovering + önceki doğrulanmış veri. [00](mvp-01-single-image-production/00-shared-shell.md), [02](mvp-01-single-image-production/02-ai-connection.md), [10](mvp-01-single-image-production/10-shared-dialogs-and-states.md).
- [ ] Disabled gerekçesi erişilebilir; AI'yı açmak için yerel çalışmayı bloke eden modal yok. Bağlantı geri geldiğinde kullanıcı istemeden istek gönderilmez.

### DS.11 · Form / long work / confirmation
- [ ] Taslak → doğrulama → gönderim → kalıcı iş kimliği; duplicate submit yok, uydurma ilerleme yok, slot retry hedefli.
- [ ] Yerel preview pending → hazır → onay/kaydet; hata değerleri ve önceki kalıcı sonuçları korur. Dialog hedef ve etkiyi söyler, Cancel değişiklik yapmaz.
- [ ] Ortak durumlar [10](mvp-01-single-image-production/10-shared-dialogs-and-states.md); approval içeriği [07](mvp-01-single-image-production/07-approval.md), export [09](mvp-01-single-image-production/09-png-export.md).

### DS.12 · Pixel art / HD ortak yüzey matrisi

| Yüzey | Ortak | Pixel art | HD |
| --- | --- | --- | --- |
| Üretim | Prompt, referans, profil açık/kapalı, hedef, aday sayısı | 16/32/64/128 hedef, grid isteği, isteğe bağlı Palette Lock | Source boyutu hedef veya W/H, yerel 2K/4K; grid/lock otomatik gelmez |
| Review | Source, prepared preview, 1:1, zoom, Candidate kimliği, onay | Grid güveni, X/Y pitch/phase, nearest enlargement | Oran, contain/pad veya açık crop, klasik yerel resample |
| Editor | Alfa, yerel chroma, silgi/undo, gerçek ölçü, kaynak koruma | Grid düzeltme, tam sayı büyütme, palet eşleme/lock | Yerel resize, kısmi alfa; pixel grid, binary alpha ve palet dayatması yok; dönüşüm açık seçimse göster |
| Export | Revision, yol, gerçek ölçü/alfa, açık yeniden teslim | İlgili grid/blok ve kilitli palet doğrulaması | Oran/alpha/exact hedef; grid/blok ve kapalı palet için N/A |

- [ ] Aynı kabukta iki modu yan yana çiz; HD için ayrı uygulama veya sahte native kalite/çözünürlük seçicisi yok.

### DS.13 · Desktop implementation mapping

| Paper primitive/pattern | Mimari karşılığı |
| --- | --- |
| Token, buttons, form, menus, dialogs | `packages/ui`: shadcn/ui + Base UI + Tailwind CSS; render kompozisyonu `apps/desktop` |
| Editör viewport, grid overlay, eraser | Canvas 2D + Pointer Events; callback-ref denetleyici, TanStack Store açık editör durumu; görüntü sonucu Rust, React geçici etkileşim |
| Composer / Style Profile | TanStack Form + Zod, form taslağı; gönderim ve yerel işlem doğrulaması core |
| Jobs / Library | TanStack Table (satır/sıralama/filter), CSS Grid candidate karşılaştırması; gerektiğinde TanStack Virtual |
| Proje/PNG seçici, Finder, pencere | Electron main/native sistem işlemleri, izinli preload/IPC; renderer Node/dosya sistemi erişmez |
| Hata, job, kayıt, preview ve export sonucu | oRPC + Zod + MessagePort, utilityProcess/napi-rs → Rust; durable state/recovery core, olay sonrası ekran güncellemesi |
| Geçici UI vs kalıcı bilgi | Store/form seçili araç, zoom, draft; Rust proje dosyaları, ayrı katalog/iş günlüğü SQLite ve sürümlü Generation Record |

Paper'daki etkileşim görsel prototiptir; render gecikmesi/gerçek piksel doğruluğu, Retina ve recovery ancak kod testlerinde doğrulanır. Altyapı bileşeni çizimi yeni servis, route, API veya bağımlılık kararı değildir.
