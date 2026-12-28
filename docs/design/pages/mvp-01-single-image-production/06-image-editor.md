# 06 · Image Editor

Ortak: [DS](../design-system.md) · [Editor shell](00-shared-shell.md#002--editor-shell) · [Onay](07-approval.md) · [Durumlar](10-shared-dialogs-and-states.md).

Grid, ölçek, gerçek boyut, arka plan, alfa eşiği, palet, renk varyantı, silgi ve HD aynı görsel düzenleme yüzeyinin araçlarıdır. Ayrı spec ekranları değildir. **06.1 tek kanonik viewer, 06.2–06.6 aynı editörün araç/inspector durumlarıdır.** Paper artboard'larında görünüm aynı canvas, kimlik başlığı, zoom ve onay çerçevesinden türetilir; Grid, Background, Palette veya Cleanup için ayrı ana navigasyon hedefi ya da baştan çizilmiş editör yok. 05.3 Candidate Review yalnız grid/ölçü ayarlarının aynı compact kontrolünü kullanır; kapsamlı düzenleme 06'da devam eder. 08.2 ve 09.2, 06.1'i salt okunur instance olarak kullanır. Araç değişirken düzenleme bağlamı (girdi Candidate/Revision, seçili Source, son geçerli sonuç ve hedef) korunur; yeni aday sonucunun kimliği girdi kimliğiyle karıştırılmaz.

| Ekran grubu | Ne çizilir |
| --- | --- |
| 06.1 · Ortak görsel inceleme | Source/result role, gerçek ölçü, 1:1, zoom |
| 06.2 · Pixel grid ve boyut | Grid tespiti, ayar, pad/crop, integer scale |
| 06.3 · HD size | Kaynak ölçüsü hedef veya yerel HD resize |
| 06.4 · Background & alpha | Chroma-key, eşik öncesi görsel, saydamlık |
| 06.5 · Palette & color | Palette Lock, remap, renk eşleme, bağımsız varyant |
| 06.6 · Manual cleanup | Silgi, Undo, yerel aday durumları |

**Paper çizim durumu (10 Aralık 2026):** [06 · Image Editor](https://app.paper.design/file/01M8Y5V6ZZVMYE6ACWXEMP2DC3/p-1-0) üzerinde 24/24 artboard (6 grup) çizildi ve 1440 px görsel kontrolü yapıldı. Design System ile 275 token adı/değeri eşleşiyor. Aşağıdaki checklist çizim kapsamını gösterir; ürün davranışı onayı veya uygulama kabulü değildir. Geçersiz değer, hesaplanan/eski önizleme, kayıt hatası ve kaydedilmemiş taslakla çıkış [10.2–10.3](10-shared-dialogs-and-states.md#102--form-preview--persistence) içindeki ortak durum instance’larıdır; 06'da tekrar çizilmez. Dar pencere kabuğu 00.2'nin sorumluluğundadır. Fiziksel 1:1, etkileşim/klavye ve gerçek işlem doğrulaması ilgili ticket'larda kalır.

06.5 Palette audit/remap örneği, aynı Source'tan türeyen ayrı kurgusal C-107 girdisini kullanır: 11 opak renk, Ember 16 dışında 1 renk (18 piksel); remap önizlemesinde 10 opak renk, palet dışında 0. C-101'in korunmuş sonucunu değiştirdiği varsayılmaz.

## 06.1 · Ortak görsel inceleme

**Artboard’lar**

- [x] `06.1 · Inspect · Candidate prepared 32x32 and original · 1440`
- [x] `06.1 · Editor · Revision read-only · 1440`
- [x] `06.1 · Viewer · Actual size 1:1 and enlarged · 1440`
- [x] `06.1 · Viewer · Reopened export actual 64x64 · 1440`

### İçerik ve eylemler

Kanonik viewer tüm Review, Library Detail ve Export'ta kullanılır. Görüntü başlığı rolü belirtir: Original Source (SRC ID, decode boyutu), Prepared Candidate (C ID, parent varsa A/R, actual boyut), Revision (A/R, active veya previous) veya Export file (E ID, kaynak A/R, bağlı özgün Source ID ve ölçüsü, Revision Target Size, yeniden açılan dosyanın decode edilmiş Actual Size). Target Size bilgisi hazırlık dışında salt okunur; düzenlenebilir hedef yalnız hazırlık bağlamında. Export yeniden açılışında bağlı kayıt yoksa Source/Target için bilinmiyor; dosyadan okunan Actual gösterilir. Zoom sadece görüntüleme. Örn. SRC-101 1024×1024, Target 32×32, Prepared C-101 32×32, Zoom 800%. Onaylanan 32×32 R1'i düzenlerken başlangıç görseli R1, köken SRC-101; düzeltmeler kaynak/önceki Revision'a yazmaz. AI editin yeni Source'u ve parent R1 birlikte görünür. Eşik öncesi veya ölçek öncesi ara girdi Original Source diye etiketlenmez.

Canvas merkezde; öneri Original / Result toggle veya yan yana görünüm, 1:1, Fit, zoom in/out (numeric oran), pan/scroll, checkerboard ve alternatif zemin. 1:1 = görüntü pikseli : çizim yüzeyi pikseli 1:1; Retina/device scale hesaba katılır, CSS zoom etiketiyle geçiştirilmez. Dar pencerede gerekirse scroll; otomatik fit'e kayma yok. Pixel nearest büyütme, HD'de uygun görüntü örneklemesi; görünüm ayarı PNG'yi değiştirmez. Kullanıcı 1:1 ile büyütme arasında geçebilir; yeniden açılan teslim PNG'sinin ölçüsü gerçek decode'dan (32 veya 64), kayıt hedefinden kopyalanmaz. Fiziksel ekran değişimi kabulü 11.01.

Fare tekerleği ve trackpad imlecin altındaki noktaya doğru yakınlaştırır; sürükleme görüntüyü kaydırır, araç çizerken Space veya orta düğme kullanılır. Araçlar tek harfle seçilir (V, G, S, C, A, P, E, R); araç değişince klavye odağı araç çubuğunda kalır.

### State ve araç sahipliği

- Aday üzerinden yerel düzenleme yeni düzenleme sonucu üretir; onaylı Revision'ın kaydı değişmez. Revision doğrudan düzenlenebilir açılır; başlıkta durumu (Active / Previous Revision) yazar ve ilk düzenleme yeni bir Candidate üretir. Yalnız açıkken yerini yenisi almış Revision `read-only` olur. Edit locally / AI Edit / Create variant girişleri yeni aday sonucuna götürür. Onay önizlemesi Review'dan taşınır; yeni ayar yoksa piksel sonucu aynı.
- Girdi Candidate/Revision kimliği ve korunmuş Source, hesaplanan geçici önizleme ve son geçerli Candidate sonucu ayrı gösterilir. 14.01 arka plan ayrımı ve 15.01 palet eşitlemesi yeni aday sonucu ister; 14.02 eşik ayarı aynı adayın eşik öncesi girdisinden yeniden hesaplanır, 16.01 açık düzenleme üzerinde Undo çalışır. Her slider değişimi veya silgi hareketi yeni kalıcı Candidate ID üretir diye varsayılmaz.
- Kalıcı kimliğin ne zaman ayrıldığı (Apply / açık yerel düzenleme oturumu), kayıt sınırı ve Undo kapsamı [Paper’da tasarım sırasında görüşülecek](../../README.md#paperda-tasarım-sırasında-görüşülecek-konular). Apply, otomatik kayıt ve açık düzenleme seçenekleri editör çizilirken değerlendirilir; girdi kimliği, geçici sonuç ve kalıcı sonuç kimliği ayrı kalır. Seçilen kayıt davranışı sonra ilgili spec/ticket'lara işlenir. Yerel önizleme/ara adım yeni AI Job oluşturmaz.
- Preview hesaplanıyor / ready / stale / invalid / save failed ayrı; eski görüntü yeni ayarın sonucu diye etiketlenmez. Onay, gösterilen güncel geçerli piksel sonucuna ve kesin Candidate kimliğine bağlanır (gerekli kalıcı kayıt tamamlanmadan başarı gösterilmez). Kayıt başarısızsa önceki geçerli kayıt ve aktif Revision değişmez. Form, seçili araç ve zoom geçici UI; gerçek RGBA ve apply/undo core.
- Grid uygulanmamış ham piksel sanatında Scale ve Eraser görüntüyü göstermeye devam eder, ilk adımı (**Set the pixel grid first** / **Set the size first**) söyler ve **Open Grid** ile doğru araca götürür.
- Proje paleti yoksa Palette aracındaki **New palette…** Art Direction'da yeni palet açar; kaydedince aynı görüntüye ve araca dönülür.
- Bozuk kaynak/önizleme hatasında gerçek kimlik, Retry; boş canvas gerçek saydam resim değil. Onay/export başarı göstergesi yok. Worker recovery ve bağlantı ayrımı 10.
- Editor ana görünümünde Local etiketli araçlar; AI Edit sadece onaylı Revision kaynağıyla [04.2](04-generation-composer.md#042--ai-prompt-edit), bağlantı yokken gerekçeli engel. Import ve mevcut Candidate yerel olarak düzenlenebilir.

### Adım geçmişi, başlık ve Keep

- Başlıktaki Source, girdi ve adım chip'leri düğmedir. Source chip'i özgün görseli, girdi chip'i açılan görseli gösterir. Adım chip'i bu oturumun kayıtlı adımlarını listeler ve seçilen adıma gider.
- Durum kapsülündeki **Undo** ve **Redo** (⌘Z, ⇧⌘Z) önce açık silgi taslağının hareketlerini, sonra kayıtlı adımları gezer. Hiçbir adım dosya silmez. Geri alınmış adımdan sonra yapılan kayıt, ilerideki adımları listeden çıkarır.
- **Keep C-…** yalnız tuvalde görünen görseli onaylar. Görünen görsel kayıtlı sonuç değilse sorar:
  - Uygulanmamış önizlemede (dokunulmamış ilk önizleme dahil) **Apply and keep** ve **Keep C-… without it**.
  - Tuvaldeki pikseller başka bir kayıtlı sonuçla aynıysa iki sonucu kimliği ve ölçüsüyle yan yana sunar (**Keep C-D1C4 · 64×64**, **Keep C-33A0 · 192×192**).
  - Önizlemesiz seçim onay panelini Inspect üzerinde açar; arkada onaylanan görsel görünür. Panel **Cancel** ile kapanırsa sonraki Keep yeniden sorar.
- Görsel tuvale gelene kadar Keep kapalıdır ve nedenini söyler.
- Onay panelindeki **Prepare at …** paneli kapatıp Grid'i o ölçüyle açar.
- Panele sığmayan görsel tekerlek ve kıstırma ile imlecin altındaki nokta sabit kalarak yakınlaşır; sürükleme, orta tuş, Space veya ok tuşlarıyla gezilir. Araç değiştirince ve Split'te aynı bölge görünür. Before ve After farklı ölçüdeyse aynı orantıyla gösterilir.
- Değiştirilmiş ama uygulanmamış Grid, Scale veya Alpha ayarıyla editörden çıkarken **Leave without applying?** sorulur. Tek değişiklik açık araçtaysa ve önizlemesi hazırsa **Apply and leave** önce kaydeder. Araç değiştirmek ayarı korur ve sormaz.
- Apply, kayıtlı sonuç önizlemeyle aynı piksellere sahipse kapalıdır ve nedenini söyler. Çift tıklama tek kayıt üretir.
- **Image background** seçimi True size ile ana tuvale birlikte uygulanır.
- Checks'teki Palette satırı kullanıcının bu görsel için seçtiği veya kaydettiği paleti kullanır; seçim yoksa satır görünmez.
- Checks satırları okunurken **Checking…**, okunamazsa **Could not check** ve **Retry** gösterir.

### Durumlar

- Original/Result/Revision/Export; hesaplanıyor, ready, stale, invalid, save failed; export açılışında gerçek decode, bilinmeyen ölçü bilgisi.

**İlgili ticket’lar:** [07.01](../../../specs/mvp-01-single-image-production/07-png-import/tickets/01-single-png-import.md) · [10.01](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) · [11.01](../../../specs/mvp-01-single-image-production/11-real-size-view/tickets/01-view-at-1-1-while-editing.md) · [11.02](../../../specs/mvp-01-single-image-production/11-real-size-view/tickets/02-reopen-an-exported-png-at-its-actual-size.md) · [12.01](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) · [13.02](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) · [14.01](../../../specs/mvp-01-single-image-production/14-background-transparency/tickets/01-remove-the-background.md) · [14.02](../../../specs/mvp-01-single-image-production/14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) · [16.01](../../../specs/mvp-01-single-image-production/16-manual-cleanup/tickets/01-manual-cleanup.md) · [18.01](../../../specs/mvp-01-single-image-production/18-png-export/tickets/01-validate-the-exported-png.md) · [21.03](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

## 06.2 · Pixel grid ve boyut

**Artboard’lar**

- [x] `06.2 · Grid · Automatic prepared result · 1440`
- [x] `06.2 · Grid · Uncertain pitch preview · 1440`
- [x] `06.2 · Grid · Pad versus explicit crop · 1440`
- [x] `06.2 · Scale · Integer 32 to 64 · 1440`

### İçerik ve eylemler

Grid paneli: hedef W/H (16/32/64/128 örnekleri), algılanan grid (X/Y piksel ölçüsü/pitch, X/Y phase/kayma), önerilen sonuç ve uyarı; manuel değer girişi, ilgili Source üzerinde grid overlay, hesaplama sonucu exact hedef boyut. Grid guide kullanıldıysa bilgi; güvenilmez ise "Grid uncertain", sahte kesinlik yok. Görünür siluet/kenar karşılaştırması; aspect korunur, transparent padding veya açık crop seçimi; anlamlı siluet kesiliyorsa inceleme gerekir, otomatik onay yok. Apply/yenilenen preview yalnız o adayda; aynı kontroller 05.3'te compact panel olarak kullanılır. Tespit güven ölçütü [12.03’te karara bağlandı](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md).

Scale paneli: başlangıç sonucu (ör. 32×32), tam sayı çarpanı 2, hedef 64×64, sonuç 64×64 ve 2×2 aynı RGBA blok garantisinin doğrulama durumu; nearest, yeni detay yok. Zoom 200% ile dosya 2× scale ayrı. Source ölçüsü sabit, scale işleminin girdi ölçüsü ve decode sonucu ayrı. Tam sayı olmayan büyütmeyi aynı garantiyle sunma. Scale her zaman ölçeklenmemiş görselden başlar, bu yüzden katsayılar çarpılmaz. **Remove scale** bu görsele döner ve paneli **1×** ile bırakır; kendi adımı olduğu için Undo ölçeği geri getirir. Ölçeklendikten sonra düzenlenen görselde **Bring back to 64×64** sprite ölçüsüne döndürür. Kaynak ölçüsünde içe alınan, kenarı en fazla 128 piksel olan Pixel art doğrudan ölçeklenir. Diğer görsellerde kayıtlı grid yoksa Scale **Set the pixel grid first**, görsel 128 pikselden büyükse **Make it a sprite first** der ve **Open Grid** sunar. Grid tespit edilmediyse pitch alanları boş kalır ve **Auto** gösterir. Grid/scale yereldir; alpha/palet kullanılan kurallar görünür, önceki araç ayarı gizlice sıfırlanmaz.

### Durumlar

- Otomatik grid, belirsiz X/Y pitch/phase, padding/kırpma riski, geçersiz değer, hesaplanıyor; tam sayı ölçek doğrulandı/hata.

**İlgili ticket’lar:** [10.01](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) · [10.02](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/tickets/02-scale-by-an-integer-factor.md) · [12.02](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/02-adjust-an-uncertain-grid-manually.md) · [12.03](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/tickets/03-evaluate-grid-detection-on-sample-candidates.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

## 06.3 · HD size

**Artboard’lar**

- [x] `06.3 · HD editor · Source size target · 1440`
- [x] `06.3 · HD size · Contain 2048 preview · 1440`
- [x] `06.3 · HD resize · Cover 3840x2160 · 1440`

### İçerik ve eylemler

HD aynı canvas, Source/Target/Actual, zoom ve onay. Kaynak ölçüsünü hedef al veya exact W/H; örnek 1536×1024 → 2048×2048 (contain + transparent padding), 3840×2160 (cover crop açık seçimi); gerçek crop alanı ve en-boy oranı gösterilir. Germe yok; klasik yerel resample, native 2K/4K veya detay yaratma iddiası yok. HD varsayılanında grid, binary alpha, tam sayı blok ve Palette Lock yok; palette eşleme gibi pixel art dönüşümü ancak açık kullanıcı eylemiyle, etkisi önizlenerek. Kısmi alfa korunabilir; background ve silgi aynı araç ailesi. Learned SR kapsam dışı.

### Durumlar

- Kaynak hedefi, contain/pad, cover/crop, geçersiz ölçü, resample pending/error; grid/palet otomatik değil.

**İlgili ticket’lar:** [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md)

## 06.4 · Background & alpha

**Artboard’lar**

- [x] `06.4 · Background · Opaque source chroma key · 1440`
- [x] `06.4 · Alpha · Native alpha inspection · 1440`
- [x] `06.4 · Alpha · Cutoff clears 5 px · 1440`
- [x] `06.4 · Alpha · Threshold lowered restores tip · 1440`
- [x] `06.4 · Background · Ambiguous separated content · 1440`

### İçerik ve eylemler

Gerçek alfa decode durumu (RGBA olmak tek başına şeffaf değil). Remove Background, yerel Chroma-key (zemin rengini seç/görselden örnekle; tolerans gerekiyorsa kontrol tasarımı Paper'da, yöntem kararı 14.03), önizlemede etkilenen zemin/kenar, saydam alan; opak karakter RGB ve kenar temizliği incelenir. Native alfa varsa korunmuş eşik öncesi kaynak; opak zemin için yerel ayırma aday yöntemi. 14.03 seçilecek yöntem ve eşik öncesi kaynak türünün sahibidir: seçilen yöntem AI ise AI label ve bağlantı engeli, yerelse Local. Offline chroma-key ve eşik her hâlde açık.

Kısmi saydam piksel yoksa Alpha, slider yerine **Edges are already clean** gösterir. Varsa cutoff alanı hemen açılır. Hiçbir pikseli değiştirmeyen cutoff **No pixels change at N** der ve uygulanmaz.

Alpha Threshold slider + sayı önerisi; eşik öncesi korunmuş görsel işaretli, Original Source ve current result ayrı. Eşik her değişimde aynı eşik öncesi girdiden hesaplanır; artırınca ince kılıç ucu kaybolur, azaltınca geri gelir. Sonucu target 32×32 1:1 ve büyütülmüş olarak göster; önceki yıkıcı alfa sonucundan tekrar hesaplama değil, yeni AI işi yok. Ayrık anlamlı öğe / belirsiz eşikte otomatik silme reddi; kullanıcı inceleme/manuel ayar. HD'de kademeli alfa korunur ve binary-alpha tek nesne varsayımı otomatik değil. Tamamen opak HD görselin arka planı yerelde ayrılmaz. Saydamlık arka planı yalnız görüntüleme; alpha denetimi gerçek PNG'den.

Library seçili görsel editöründe Original Source yanında tek Background & alpha paneli bulunur. Başarılı ayırmadan sonra ayar formu Background preparation settings altında kapanır; Saved background results seçicisi saklanan sonuçlara erişim sağlar. Yeni eşik Candidate'ı tek aktif sonuç olarak açılır; kaydedilmiş geçmişin diğer editörleri aynı anda mount edilmez. Önceki eşik sonucu silinmez.

### Durumlar

- Opak fon, native alfa, eşik artışı ve geri çekişi, belirsiz ayrık içerik, işlem pending; yönteme bağlı AI engeli, yerel chroma/threshold etkin.

**İlgili ticket’lar:** [14.01](../../../specs/mvp-01-single-image-production/14-background-transparency/tickets/01-remove-the-background.md) · [14.02](../../../specs/mvp-01-single-image-production/14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) · [14.03](../../../specs/mvp-01-single-image-production/14-background-transparency/tickets/03-decide-the-background-removal-method.md) · [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

Cutout ayrık parçaları **After** tuvalinde vurgular ve **RESULT** bölümünde sayısını gösterir. **Remove this piece** veya **Remove these N pieces** önizlemeyi yeniler. **Apply cutout** onaylı önizleme hazır olduğunda etkinleşir. Renk, örnek veya tolerans değiştiğinde ve **Reset** ile onay sıfırlanır. Kenar eşleşmezse **Review background separation**, kenardan renk örneği almayı veya **Open Eraser** ile kenara değen pikselleri temizleyip Cutout'a dönmeyi önerir. İlk kaydı opak olan görselde yerel silme sonrası **Alpha**, **Remove background** eylemini sunar.

## 06.5 · Palette & color

**Artboard’lar**

- [x] `06.5 · Palette · Lock enabled and palette check · 1440`
- [x] `06.5 · Palette · Remap before and after · 1440`
- [x] `06.5 · Variant · Red potion three color mapping · 1440`
- [x] `06.5 · Variant · Top region affected · 1440`
- [x] `06.5 · Variant · Optional material and seed · 1440`

### İçerik ve eylemler

**Palette ve remap (ilk iki artboard)**

- Kayıtlı [Palette](03-art-direction.md#031--palette) seçici, swatch'lar ve hex değerleri.
- Kayıtlı palet yoksa araç bunu söyler ve **New palette…** ile Art Direction'da yeni palet açar.
- Palette Lock teknik kısıt; Remap to palette ayrı yerel dönüşüm, yeni aday sonucu. Source ve saydamlık korunur.
- Before/after, palette dışı renk ve doğrulama. Kilit kapalıyken palet dışı renkler zorlanmaz; HD yalnız açık seçimle.

**Red/Blue potion (üçüncü ve dördüncü artboard)**

- Girdi A-03/R1 → Create color variant; üç kırmızı kaynak tonu → üç mavi hedef tonu.
- Seçili renklerin tüm eşleşen pikselleri overlay ile görünür: tıpa da etkilenir. Seçim/varsa yerel renk maskesi veya eşleme değiştirilebilir; eşlenmeyen ve seçim dışı RGBA ile alfa sabit.
- Geçerli eşlemeden yenilenmiş önizleme. Apply → bağımsız Variant Candidate; orijinal iksir değişmez. [07.3](07-approval.md#073--independent-variant) ayrı Asset oluşturur.

**Optional material and seed (beşinci artboard)**

- Basit eşleme seed'siz; seed alanı yok. İsteğe bağlı ayrı material variation seçilirse malzeme kimliği/seçim ve Local Seed; ondalık metin uint64 (0–18446744073709551615) kayıpsız, hatalı değer validation. AI seed değil.
- Yerel tarif kaynak, seçim, açık eşleme veya malzeme/seed, algoritma sürümü ve sonuçla saklanır. Aynı tarifle tekrar aynı RGBA, farklı seed yeni varyant adayı olabilir; tüm seed'ler benzersiz veya AI çizimi tekrar garantisi yok.
- Kayıtlı tarifi yeniden uygulama yerel işlem, eski PNG aynen gerekiyorsa kayıtlı dosyayı aç. Recipe/ayar preset ekranı yok.

### Durumlar

- Kilit açık/kapalı, palet dışı renk, remap before/after, tıpa etkileniyor, seed’siz eşleme, yerel seed geçersiz/tekrar; aday sonucu hazır/hesaplanıyor.

**İlgili ticket’lar:** [08.02](../../../specs/mvp-01-single-image-production/08-palette-lock/tickets/02-apply-palette-lock.md) · [13.03](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) · [15.01](../../../specs/mvp-01-single-image-production/15-palette-color-tools/tickets/01-remap-colors-to-a-palette.md) · [15.02](../../../specs/mvp-01-single-image-production/15-palette-color-tools/tickets/02-create-a-local-color-variant.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

## 06.6 · Manual cleanup

**Artboard’lar**

- [x] `06.6 · Eraser · Draft with 3 strokes · 1440`
- [x] `06.6 · Cleanup · Undo stroke · 1440`
- [x] `06.6 · Editor · Offline all local tools · 1440`

### İçerik ve eylemler

Fırça ölçüsü sprite pikseliyle verilir: 64 piksele kadar 1–4, 128 piksele kadar 1, 2, 4 ve 8, daha büyük görselde uzun kenarın 1/256'sından başlayan ölçüler ve ince iş için 1 px. Büyütülmüş sprite'ta fırça katsayıyla büyür ve bloklara oturur; silgi hiçbir sprite pikselini bölmez. Hiçbir piksel silmeyen hareket sayılmaz. Silgi araç seçimi, görünür imleç/ölçü (öneri), zoom/pan, Undo son hareket, Redo geri alınan hareket. Bir sürükleme bir geri alınabilir düzenleme; geri alma RGBA'yı geri getirir, Source ve onaylı Revision değişmez. Sonuç açık düzenleme önizlemesinde görünür; kesin Candidate kimliği ve kayıt sınırı 06.1 çizilirken Paper’da belirlenir. Undo yoksa neden disabled, hata sırasında önceki geçerli sonuç korunur. Yerel araçların hepsi offline çalışır; AI eylemi farklı etiket ve gerekçeyle devre dışı. Geniş HD görselde de aynı etkileşim. Katman, fırçayla çizim, timeline veya maskeli AI edit yok.

### Durumlar

- Silme, Undo var/yok, işlem hatası, offline; 06.1 açık kayıt modeli, Source/Revision değişmez.

**İlgili ticket’lar:** [16.01](../../../specs/mvp-01-single-image-production/16-manual-cleanup/tickets/01-manual-cleanup.md) · [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

**Spec:** [07](../../../specs/mvp-01-single-image-production/07-png-import/spec.md) · [08](../../../specs/mvp-01-single-image-production/08-palette-lock/spec.md) · [10](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/spec.md) · [11](../../../specs/mvp-01-single-image-production/11-real-size-view/spec.md) · [12](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/spec.md) · [13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · [14](../../../specs/mvp-01-single-image-production/14-background-transparency/spec.md) · [15](../../../specs/mvp-01-single-image-production/15-palette-color-tools/spec.md) · [16](../../../specs/mvp-01-single-image-production/16-manual-cleanup/spec.md) · [19](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/spec.md) · [20](../../../specs/mvp-01-single-image-production/20-hd-art/spec.md) · [21](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).
