# 08 · Library & Asset Detail

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [Viewer](06-image-editor.md#061--ortak-görsel-inceleme) · [Durumlar](10-shared-dialogs-and-states.md).

**Yüzey sınırı:** 08.1 tek proje galerisi/arama alanıdır; aday ve onaylı Asset görünümleri ayrı veri kimlikleri taşır ama aynı galeri desenini kullanır. 08.2 seçili öğe detayı, 08.3 aynı detayın Generation Record/Lineage panelidir. 06.1 viewer, 05.2 iş bilgisi ve 09.3 export kaydı instance veya hedef bağlantı olarak kullanılır; ayrı soy ağacı uygulaması, job galerisi veya export geçmişi ekranı eklenmez.

| Ekran | Ne çizilir |
| --- | --- |
| 08.1 · Library & search | Onaylı Assets / Candidates, arama/etiket, iş geçmişi bağlantısı |
| 08.2 · Asset / Candidate detail | Kimlik, görsel, etiket, Revision ve eylemler |
| 08.3 · Generation Record & Lineage | AI/yerel geçmiş ve doğrulanan gerçek girdiler |

## 08.1 · Library & search

**Artboard’lar**

- [x] `08.1 · Library · Approved gallery · 1440`
- [x] `08.1 · Library · Pending candidates · 1440`
- [x] `08.1 · Library · Search tags filtered · 1440`
- [x] `08.1 · Library · List and Asset inspector · 1440`
- [x] `08.1 · Library · Narrow list and keyboard focus · 1100`
- [x] `08.1 · Library · Empty project · 1440`
- [x] `08.1 · Library · No search results · 1440`
- [x] `08.1 · Library · Loading saved catalog · 1440`
- [x] `08.1 · Library · Rebuilding catalog offline · 1440`
- [x] `08.1 · Library · Missing media in gallery · 1440`

**Paper yerleşimi:** 00 Library shell ve 320 px Asset inspector korunur; All assets / Candidates ayrı Library görünümleridir. Candidate inspector da aynı kimlik başlığı, preview, detay satırları ve footer iskeletini kullanır; Revision/Export yerine Candidate kimliği, Source ve onay eylemleri görünür. Shelves ve List aynı katalog görünümünün sunumlarıdır. 1440 px List görünümünde seçili Asset inspector ile birlikte; 1100 px List varyantında inspector kapalı çizilir. Seçili satırda görünür klavye odağı, ↑/↓ gezinme ve Enter ile detay erişimi korunur. Detaydan dönüşte filtre ve seçim korunur. Shell aramasında 00 ile aynı ⌘K kısayolu görünür; aktif iş yoksa Jobs sayacı gizlenir ve gerçek bağlantı durumu gösterilir. Katalog yüklenirken ve yeniden kurulurken henüz kullanılamayan kontroller disabled durumundadır. Shelves/List varsayılan Fit önizlemesini gösterir; 2×/3× gerçek ölçek seçenekleri ayrı seçilir. Inspector'daki 1:1 inset ana görselin üzerine binmez; iki sunum ayrı alanlarda tutulur.

### İçerik ve eylemler

Proje kapsamlı galeri, Approved Assets / Candidates ayrı segment önerisi, Jobs geçmişi 05'e link. Asset kartı: aktif Revision thumbnail, ad, sanat türü, gerçek ölçü, etiketler, Asset ID/aktif Revision; Candidate kartı: hazırlanan görsel (varsa), Candidate ID, köken, target/actual ve approval pending; "onaylı" listesine düşmez. Başarısız slot Candidate değil, Jobs'da kalır; Candidates altındaki not yalnız böyle bir slot varken görünür. Yerel düzenleme zinciri en yeni sonucun kartında toplanır; inspector'daki **Earlier steps (N)** satırları önceki adımları açar. Kart başlığı kaynak adı ve son işlemdir (01-fener-bekcisi · 64×64 grid). Ölçüsü bekleyen içe alma kartında Needs 64×64, inspector'da Prepare at 64×64 birincil eylemdir. Inspector footer'ındaki Remove tek sonucu hemen kaldırır; birden çok sonuç için Remove… onay ister. İkisi de Undo bildirimi gösterir. Imported PNGs kartı Not used yet, Newest: 64×64 grid veya Used in … yazar. Kart seçimi detail/editor'a; Generate / Import üst eylemleri. Arama alanı, etikete göre filtre ve temizle; asset etiketleri düzenlenebilir ve saklanır. Diğer filtreler (ör. art type) öneridir, Paper kararı.

Boş Project → Import / Generate (AI uygunluğuna göre); filtre sonucu yok → temizle, proje boşmuş gibi gösterme. Onaylı Asset yok ama aday varsa All assets, bekleyen aday sayısını ve Review Candidates eylemini gösterir; boş Candidates, Imported PNGs ve Previous revisions kendi açıklamasını ve dolu görünüme giden eylemi taşır. Loading / katalog rebuild / invalid record / missing media ayrımı. Katalog dosyalardan yeniden kurulabilir; geçici indeks kaybı dosya silindi demek değil. Offline açık, AI uyarısı yalnız AI eyleminde. Çok asset, uzun ad, HD thumbnail, dar pencere ve klavye kart gezinimi test çizimi.

Mevcut yerel düzenleme yüzeyinde Library üst alanında Import PNG ve gerçek Candidates / Revisions / Inspect PNG sekmeleri bulunur; yalnız seçili bölüm gösterilir. Candidate ve Revision kartlarında thumbnail, durum, ölçü ve kısa kimlik bulunur. Open candidate / Open Revision tek detay açar; tüm teknik formlar ve tam kimlikler galeri kartlarında yoktur. Başarılı import doğrudan yeni Candidate editor'ünü açar. Aktif Revision'lar önce, önceki Revision'lar kompakt tarihçe olarak gösterilir; önceki kayıt salt okunur ve View active Revision ile aynı Asset'in aktif kaydına gidilir. Bu düzenleme henüz katalog, arama veya 08.1 galeri kabulünün yerine geçmez.

**Düzen tutma (25 Aralık 2026).** Araç çubuğundaki sıralama (Newest, Name, Size) her görünümde geçerlidir. Asset adının yanındaki kalem ve karodaki sağ tık menüsü aynı **Rename Asset** penceresini açar. Sağ tık menüsü önce karoyu seçer ve inspector'daki eylemleri taşır. Kenara ayrılan adaylar **Set aside** görünümüne geçer; görünüm boşken listede yer almaz.

Library açılınca ilk rafın ilk öğesi seçilidir. Daha önce açılmış bir görünüme veya rafa dönünce önceki sonuç hemen görünür ve arkada tazelenir. İçe aktarılan PNG onaylandıysa kartı ve inspector'ı aynı durumu (`Approved`) gösterir.

### Durumlar

- Dolu/boş, candidate/approved, filtre/no results, loading/rebuild/media error; offline aynı.

**İlgili ticket’lar:** [04.03](../../../specs/mvp-01-single-image-production/04-projects/tickets/03-close-and-reopen-a-project.md) · [13.01](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) · [17.02](../../../specs/mvp-01-single-image-production/17-library/tickets/02-browse-the-project-gallery.md) · [17.03](../../../specs/mvp-01-single-image-production/17-library/tickets/03-search-tag-and-filter-assets.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

## 08.2 · Asset / Candidate detail

**Artboard’lar**

- [x] `08.2 · Asset · Knight active R2 · 1440`
- [x] `08.2 · Asset · Previous R1 · 1440`
- [x] `08.2 · Asset · Compare last exported · 1440`
- [x] `08.2 · Candidate · Imported unapproved · 1440`
- [x] `08.2 · Asset · HD Forest guardian · 1440`
- [x] `08.2 · Asset · Edit tags · 1440`
- [x] `08.2 · Asset · Tag save failed · 1440`
- [x] `08.2 · Asset · Missing media · 1440`
- [x] `08.2 · Asset · Offline AI action unavailable · 1440`

**Paper yerleşimi:** 06.1 viewer ve kimlik satırı, Preview / Record seçimi, Revision dock ve True size kartı kullanılır. Last exported karşılaştırması E-01'e bağlı R1 ile R2'yi aynı zoom'da gösterir; 32×32 ve 64×64 farklı gerçek ölçüler olduğundan doğrudan değişen piksel sayısı gösterilmez. Karşılaştırma kartlarının başlıkları ve ölçü etiketleri görsel boyutundan bağımsız aynı üst/alt hizayı korur. Export eylemi görüntülenen onaylı Revision'a bağlıdır; ortak örnekte E-01, R1 ve game/art/knight.png yoluna işaret eder. Tag popover'da Enter ekler, Save kaydeder, Escape/Cancel kapatır; kayıt hatası taslağı korur.

Candidate, Revision ve Record inspector'ları aynı 336 px kart ailesini, başlık bandını, 14 px yatay iç boşluğu, bölüm ayraçlarını ve label/değer satırlarını kullanır. 08.2'de inspector kartları 12 px aralıklı tek dikey akıştadır; kartların bağımsız sabit Y konumları yoktur. True size karşılaştırmasında önizleme kuyularının üst/alt hizası ve etiket baseline'ı aynıdır; görseller kendi gerçek ölçü ve zoom değerlerini korur. Onaysız Candidate'da Revision ve Export bölümleri yerine Source ve Approval bilgisi bulunur; True size aynı viewer kartının 1×/2× sunumudur. Recovery kartı da aynı başlık ve eylem düzenini korur. Target ve Actual ayrı gösterilir; medya açılamadığında kayıtlı ölçü Saved actual olarak tanımlanır, doğrulanmış yeni bir ölçüm gibi sunulmaz. Eksik thumbnail durumunda görsel yerine recovery işareti kullanılır; zoom, karşılaştırma ve görüntüye bağlı eylemler devre dışı, kayıt ve mevcut diğer Revision erişimi açık kalır.

HD aynı viewer ve Revision inspector'ını kullanır. A-06/R1 kaynak, hedef ve gerçek ölçüsü 1536×1024 olan örnekte 50% önizleme ve 1:1 center crop ayrıdır; pixel-art grid, Palette Lock ve değişen piksel lensi varsayılan olarak gösterilmez.

### İçerik ve eylemler

Seçili Asset adı/ID ve görüntülenen Revision (aktif / önceki), Source/Target/Actual, viewer 06.1, tags (ekle/çıkar/save), Generation Record ve lineage. A-01/R2 aktif, R1 önceki ve okunabilir; R1 açılırken gösterilen ve aktif kimlik farklı. Önceki revizyon seçicisi asgari erişim; revision silme, geri döndürme, tam tarihçe aracı MVP 4’te. Eylemler: Edit locally (düzeltme Candidate), AI Edit ([04.2](04-generation-composer.md#042--ai-prompt-edit)), Use as reference (yeni Asset üretimi), Create color variant ([06.5](06-image-editor.md#065--palette--color)), Export PNG (kesin seçili onaylı Revision), Show in Finder. E-01 varsa bağlı R1/yol bilgisi 09'la aynı; E-02 aynı yolu yeniden yazmışsa eski receipt geçmiş teslimi gösterir, mevcut dosyanın kimliği olarak sunulmaz. Bu bilgi Delivery Status yönetimi değildir.

Candidate detail: Candidate ID, Source, varsa amaç/parent, hazırlanan preview; Open in Editor / Review / Approve; onaylı Asset ya da Revision yoksa alanlar gösterilmez, doğrudan Export yok. Önceki Revision ve Source korunur. Aktiflik ve AI iş durumu ayrı. Eksik Source/record ve invalid medya hata, tekrar ara/aç; mevcut diğer sonuçlar korunur.

### Durumlar

- Aktif/önceki Revision, onaysız Candidate, etiket düzenleme/kayıt hatası, eksik medya, AI eylemi engelli.

**İlgili ticket’lar:** [06.03](../../../specs/mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) · [07.01](../../../specs/mvp-01-single-image-production/07-png-import/tickets/01-single-png-import.md) · [13.02](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) · [17.01](../../../specs/mvp-01-single-image-production/17-library/tickets/01-store-the-image-and-generation-record-in-the-project-folder.md) · [17.02](../../../specs/mvp-01-single-image-production/17-library/tickets/02-browse-the-project-gallery.md) · [17.03](../../../specs/mvp-01-single-image-production/17-library/tickets/03-search-tag-and-filter-assets.md) · [18.02](../../../specs/mvp-01-single-image-production/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md)

## 08.3 · Generation Record & Lineage

**Artboard’lar**

- [x] `08.3 · Record · AI generated asset and reference · 1440`
- [x] `08.3 · Record · Candidate verified turn incomplete · 1440`
- [x] `08.3 · Record · Local import · 1440`
- [x] `08.3 · Record · Local color variant · 1440`
- [x] `08.3 · Record · Unknown settings · 1440`
- [x] `08.3 · Record · Invalid record · 1440`

**Paper yerleşimi:** Aynı detayın Record sekmesi; tıklanabilir adım kartları, Asked / Sent / Verified tablosu, kimlik/dosya satırı, Related bağlantıları ve teknik kanıt inspector'ı. Yerel import ve renk varyantında AI alanları yoktur. Renk varyantı SRC-031 → A-03/R1 → C-108 → A-04/R1 zincirini, üç açık renk eşlemesini, seçim kapsamını, algoritma sürümünü, maske/source/output hash'lerini ve seed kullanılmayan örneği gösterir. Bilinmeyen ayar ile bozuk kayıt ayrı örneklenir; gerçek görüntü erişilebildiği sürece korunur. Yerel import ve geçersiz kayıt inspector'ları da kanonik Record kartı iskeletini korur; yalnız kimlik, durum, içerik ve uygun eylemler değişir.

Tüm Record varyantlarında 336 px kart, aynı başlık bandı, ayraçlı içerik bölümleri ve en altta tek eylem footer'ı kullanılır. Teknik kanıt veya sonuç bilgisi ayrı iç içe kart değil, kanonik label/değer satırlarının bulunduğu bir section'dır. Seçili Lineage kartı sınır stili değişse de adım kartı ölçüleri değişmez. Local import, AI kaydının tablo ve adım kartı bileşenlerini kendi alanlarıyla kullanır.

### İçerik ve eylemler

Öneri: detail inspector içinde "Generation Record" ve "Lineage" bölümleri; uzun metin/teknik alanlar açılır. Kaynak ile sonuç arasındaki ilişkiler tıklanabilir link/satır/thumbnail, tam graph editor gerekmez.

| Grup | Gösterilecek içerik |
| --- | --- |
| Kimlik ve dosya | Şema sürümü, sonuç, Source ID, varsa Asset/Revision, proje göreli yol, source/output SHA-256, gerçek width/height, alfa, Target Size ayrı; Show image / Show record in Finder |
| AI girdileri | J/S/Attempt, varsa thread/turn/tool ID, gerçek sağlayıcı/binary/protocol, prompt, istenen/gönderilen/doğrulanmış ayarlar ayrı; desteklenmeyen null/N/A |
| Referans | Role, A/R veya Source kimliği, girdi SHA; hangi görselin gönderildiği ve gerçekten kullanıldığı yalnız metadata doğrulandıysa; yoksa "Not verified" |
| Sonuç | Doğrulanmış artifact, terminal sonuç/hata ve kullanıcı onayı ayrı; Job detail linki varsa cihaz günlüğüne |
| Yerel işlem | Source/parent, seçim/maske kimliği ve hash, işlem/parametre/algoritma sürümü, açık eşleme veya malzeme ve varsa Local Seed, output hash; importta harici origin ve korunan kopya, AI kimliği yok |
| Soy ilişkisi | Original Source → prepared Candidate → Revision; örn. SRC-105 → C-105 → son yerel aday C-106 → A-01/R2 (düzeltme parent A-01/R1); türetildiği A/R, referanslar; A-04 blue potion A-03/R1'den, A-02 alternate pose A-01/R1 referansından; her Revision kendi kaydıyla |

Ham log yerine taşınabilir kayıt. Doğrulanamayan referans/ayar başarı diye tahmin edilmez; bozuk şema veya geçersiz kayıt açık hata. Görsel ve sürümlü JSON aynı proje klasöründe taşınabilir; başka cihazın iş günlüğü mevcut olmayabilir, kayıt yine okunur. Birebir eski görsel için kayıtlı Source/Revision açılır; AI yeniden çalıştırılmaz. Yerel renk tarifini tekrar uygulama 06.5.

### Durumlar

- AI üretim/edit, yerel import/variant, eksik terminal, unknown metadata/invalid record; gerçek kayıt eksikse varsayım yok.

**İlgili ticket’lar:** [06.02](../../../specs/mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) · [06.03](../../../specs/mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) · [09.02](../../../specs/mvp-01-single-image-production/09-style-profile/tickets/02-select-or-disable-a-style-profile.md) · [13.03](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) · [15.02](../../../specs/mvp-01-single-image-production/15-palette-color-tools/tickets/02-create-a-local-color-variant.md) · [17.01](../../../specs/mvp-01-single-image-production/17-library/tickets/01-store-the-image-and-generation-record-in-the-project-folder.md) · [17.04](../../../specs/mvp-01-single-image-production/17-library/tickets/04-inspect-generation-details-and-lineage.md) · [19.01](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md)

**Spec:** [17](../../../specs/mvp-01-single-image-production/17-library/spec.md) · [13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · [06](../../../specs/mvp-01-single-image-production/06-generation/spec.md) · [07](../../../specs/mvp-01-single-image-production/07-png-import/spec.md) · [15](../../../specs/mvp-01-single-image-production/15-palette-color-tools/spec.md) · [18](../../../specs/mvp-01-single-image-production/18-png-export/spec.md) · [21](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).
