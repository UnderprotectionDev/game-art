# 07 · Approval

Ortak: [DS](../design-system.md) · [Viewer](06-image-editor.md#061--ortak-görsel-inceleme) · [Durumlar](10-shared-dialogs-and-states.md). Tek onay çerçevesi, üç ayrı kimlik sonucu. 07.1–07.4 bağımsız navigasyon ekranları değil, Review veya Editor üzerinde kullanılan aynı onay yüzeyinin varyantlarıdır. Review veya Editor içinden aynı yüzey açılır; ayrı yaşam döngüsü sayfası değil.

**Paper:** [07 · Approval](https://app.paper.design/file/01M8Y5VACTD7AVHCTCXFZ9BQJK/p-1-0) — 12 tam pencere artboard’u, 7 panel durumunu birleştiren 1 artboard ve 05/06 ile aynı satır başlıkları. Checklist, çizimin mevcut ve görsel olarak kontrol edilmiş olduğunu belirtir; ürün kabulü değildir.

| Ekran | Ne çizilir |
| --- | --- |
| 07.1 · New Asset | İlk Asset + Revision |
| 07.2 · Correction | Aynı Asset'e yeni Revision |
| 07.3 · Independent variant | Ayrı Asset ve lineage |
| 07.4 · Approval states | Pending, valid candidate/turn incomplete, failure |

## 07.1 · New Asset

**Artboard’lar**

- [x] `07.1 · Approve · New Lantern-moth keeper · 1440`
- [x] `07.1 · Approved · A-01 R1 saved · 1440`
- [x] `07.1 · Approve · Narrow comparison · 1100`

### İçerik ve eylemler

Seçili C-101, SRC-101, prepared 32×32 (1:1/büyütme), gerçek ölçü/alfa/palet/grid bilgisi; zorunlu ad alanı (üretilmiş adayda iş başlığı ve slot numarasıyla dolu ve seçili, ör. Lantern knight 2; import'ta dosya adının okunur biçimiyle dolu ve seçili, ör. fener bekcisi; AI ad üretimi yok), isteğe bağlı Tags alanı, "Approve new Asset" ve Cancel. Ad alanında Enter onaylar. Paneli açan eylem "Keep C-…" adını taşır. Yalnız bu Candidate onaylanır, diğer kartlar değişmez. Kaydetme başarılı olunca A-01/R1 kimliği, "Approved", Open Asset / Edit locally / Export. İşte onaylanabilir başka aday varsa birincil eylem Next Candidate'tır ve o adayın onay panelini açar. Önceden hazırlanmış target sonucu R1 olur; Source korunur, başka aday kendiliğinden onaylanmaz.

### Durumlar

- Geçerli yeni aday, saving/saved/failed (07.4 instance); diğer adaylar onaysız.

**İlgili ticket’lar:** [13.01](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md)

## 07.2 · Correction

**Artboard’lar**

- [x] `07.2 · Approve · Keeper R1 to R2 · 1440`
- [x] `07.2 · Approved · A-01 R2 active · 1440`

### İçerik ve eylemler

C-106 (C-105/SRC-105'ten türetilen son yerel aday), düzeltme amacı A-01/R1, yeni prepared 64×64; önceki ve onaylanacak sonuç yan yana, "Approve new Revision". Ad ve Asset kimliği aynı, kayıttan sonra R2 aktif, R1 korunur/açılabilir. Varsa E-01 (R1, teslim yolu) "mevcut teslim değişmeyecek"; export otomatik başlamaz. Aynı sonuç AI prompt edit veya yerel düzeltme kökenli olabilir; 08.3 soy kaydı gerçek girdiyi gösterir.

### Durumlar

- Parent R1, onaylanan R2, E-01 değişmedi; kayıt hatasında aktif R1 korunur.

**İlgili ticket’lar:** [13.02](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) · [14.02](../../../specs/mvp-01-single-image-production/14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) · [18.02](../../../specs/mvp-01-single-image-production/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) · [19.01](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/tickets/01-prompt-based-image-editing.md)

## 07.3 · Independent variant

**Artboard’lar**

- [x] `07.3 · Approve · Blue potion separate Asset offline · 1440`
- [x] `07.3 · Approve · Alternate pose · 1440`
- [x] `07.3 · Approved · Alternate pose as A-02 R1 · 1440`

### İçerik ve eylemler

A-03/R1 red potion ve yeni mavi sonuç; yeni ad örneği "Blue potion" (ad ve Tags alanları 07.1 ile aynı; kayıtlı Asset'in yerel varyantında ad boş başlar; AI ad üretimi yok), "Approve separate Asset", kaynak ilişkisi ve ayrı PNG beklentisi. A-04/R1 oluşur, A-03/R1 aktifliği değişmez. Referansla yeni poz da aynı ayrı kimlik sonucu; referans A-01/R1 başka Asset'in parent/reference bilgisi olarak kalır. Correction ile Variant amacının açıklaması vardır (ilk üretim/varlık düzeltme/bağımsız kullanım); sessiz yön değiştirme yok.

### Durumlar

- Ayrı Asset amacı, soy bağlantısı, saving/failed; orijinal Asset/Revision korunur.

**İlgili ticket’lar:** [06.03](../../../specs/mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) · [13.03](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) · [15.02](../../../specs/mvp-01-single-image-production/15-palette-color-tools/tickets/02-create-a-local-color-variant.md)

## 07.4 · Approval states

**Artboard’lar**

- [x] `07.4 · Approve · Verified candidate incomplete turn · 1440`
- [x] `07.4 · Approve · Save pending · 1440`
- [x] `07.4 · Approve · Save failed · 1440`
- [x] `07.4 · Approve · Invalid or stale preview · 1440`
- [x] `07.4 · Inspector · Validation and recovery states · 2672` — boş ad, aynı ad, proje yazma engeli, Revision kayıt hatası, onaylandı/turn tamamlanmadı, PNG eksik, grid belirsizliği.

### İçerik ve eylemler

Doğrulanmış PNG + terminal tamamlanamadı: gerçek Attempt uyarısı korunur, geçerli hazırlanmış aday kullanıcı onayıyla Asset/Revision olabilir; iş başarılıya dönüşmez. Eksik/bozuk PNG veya güncel olmayan preview, kesinleşmemiş Candidate kimliği/sonuç kaydı (06.1), doğrulanamayan sonuç, yazma engeli → onay yok ve gerekçe. Yalnız ölçü eksikse panel "Prepare at 64×64 first" başlığını, şimdiki ve gereken ölçüyü, "Current image" önizlemesini ve birincil hazırlama eylemini gösterir; ad ve Tags alanları gizlidir. Eylem paneli kapatıp Grid veya HD size aracını açar. Bu durum bozuk PNG gibi anlatılmaz. Grid belirsizliği görünür inceleme uyarısı; doğru piksel sonucu kullanıcı gözden geçirir, otomatik estetik onay yok. Saving → başarı yalnız kalıcı kayıt döndüğünde; hata Candidate'yi ve önceki aktif Revision'ı korur, boşa Asset/Revision üretmez, Retry. Cancel adayın onay durumunu değiştirmez. Offline onay uygun (yerel yazma hakkı gerekir).

Onay ile Export birbirinden bağımsızdır; onaylı sonucu oyuna teslim ettiğini söyleme.

### Paper etkileşim notları

- Review ve Editor kabuğu korunur; yalnız inspector onay içeriğine dönüşür. Sonuç kimliği, hazırlanmış görselin gerçek ölçüsü ve varsa engel eylemden önce görünür. Başarı paneli kalıcı kayıt sonrasında gösterilir; Export ayrı eylemdir.
- 1100 px örneğinde 05.3’teki iki kartlı karşılaştırma, sayfalama ve dört Slot korunur; job rail geri dönüş bağlantısına dönüşür. Inspector, 1:1 ve onay eylemleri görünür kalır.
- Klavye rotası: Yeni Asset/Variant açıldığında ad alanı odaklanır ve metni seçilir; Correction'da düzenlenebilir ad alanı yoktur. Onay eyleminden önce bağlam ve engel okunabilir; Tab eylemlere ilerler, Escape kayıt başlamadan Cancel ile aynı davranışı taşır ve odak tetikleyiciye döner. Dolu Tags alanında Enter etiketi ekler, boş alanda onaylar. Kayıttan sonra odak varsa Next Candidate'a geçer. Saving sırasında çift gönderim ve Cancel engellenir.
- Ad zorunludur, aynı ad serbesttir. Varsayılan ad, etiket ve sıradaki aday kuralları [spec 13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md#adayları-hızlı-saklama) kararıdır. Paper çizimleri Tags alanını ve Next Candidate eylemini henüz göstermez.

### Durumlar

- Geçerli aday + eksik terminal, eksik/bozuk PNG, stale preview, kayıt pending/failed, yazma engeli.

**İlgili ticket’lar:** [13.01](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) · [13.02](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) · [15.01](../../../specs/mvp-01-single-image-production/15-palette-color-tools/tickets/01-remap-colors-to-a-palette.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md)

**Spec:** [13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · [05](../../../specs/mvp-01-single-image-production/05-generation-jobs/spec.md) · [12](../../../specs/mvp-01-single-image-production/12-target-size-candidate-review/spec.md) · [15](../../../specs/mvp-01-single-image-production/15-palette-color-tools/spec.md) · [18](../../../specs/mvp-01-single-image-production/18-png-export/spec.md) · [19](../../../specs/mvp-01-single-image-production/19-ai-prompt-edit/spec.md).
