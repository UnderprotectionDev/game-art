# 10 · Shared Dialogs & States

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md). Bütün yüzeylerin ortak durum çerçevesi; feature mesajları ve nesne durumları ilgili dosyada kanonik kalır.

**Yüzey sınırı:** 10.1–10.5 yalnız ortak desen/komponent artboard’larıdır; bunların hiçbiri uygulamada bağımsız bir sayfa veya navigasyon hedefi değildir. Ürün ekranları ortak feedback, dialog, recovery ve focus parçalarını ilgili bağlamda instance olarak kullanır.

| Ekran | Ne çizilir |
| --- | --- |
| 10.1 · Content & media | Loading, empty, no results, invalid/missing, retry |
| 10.2 · Form, preview & persistence | Invalid, pending, stale, save failed/success |
| 10.3 · Confirmation ve kapanış | Etki, hedef, Cancel ve açık eylem |
| 10.4 · Worker ve veri kurtarma | IPC reconnect, ownership, katalog/iş uzlaştırması |
| 10.5 · Feedback & accessibility | Sonuca bağlı bildirim, klavye rotası |

## 10.1 · Content & media

**Artboard’lar**

- [ ] `10.1 · Content · Loading empty no results · 1440`
- [ ] `10.1 · Media · Missing or invalid PNG · 1440`

### İçerik ve eylemler

Skeleton yalnız ilgili alan; boş proje/boş iş listesi eylem önerisi, arama boşluğunda filtre temizleme. Erişim/okuma/decode/schema hatası ile gerçek saydam görsel veya boş veri aynı değil. Kimlik/yol, hata özeti, Retry veya başka öğeyi aç; teknik detay gerekiyorsa açılır. Geçerli diğer veriler görünür kalır. Fake thumbnail yok.

### Durumlar

- Loading, empty, no results, missing/invalid, retry; geçerli diğer veri korunur.

**İlgili ticket’lar:** [17.02](../../../specs/mvp-01-single-image-production/17-library/tickets/02-browse-the-project-gallery.md)

## 10.2 · Form, preview & persistence

**Artboard’lar**

- [ ] `10.2 · Form · Validation and preserved draft · 1440`
- [ ] `10.2 · Preview · Computing stale result · 1440`
- [ ] `10.2 · Save · Pending failed saved · 1440`

### İçerik ve eylemler

Field validation, actionable hata; hatalı alan/odak; girilen değer korunur. Pending işlemde aynı komut tekrar gönderilmez. Eski preview üzerindeyken "Updating" ve kimlik, geçerli yeni sonuç gelmeden onay yok. Save/Approve/Import/Export başarısı ancak kalıcı sonuç doğrulandıktan sonra; "local preview ready" ile kayıt aynı değil. Save failed önceki Revision, Source, form ve son geçerli sonucu korur. Retry yalnız güvenli komut için, belirsiz AI gönderimi 05.2'ye göre. Yerel düzenlemenin kayıt modeli 06.1 ekranı çizilirken Paper’da ele alınır; bu durum çerçevesi autosave veya ayrı Save zorunluluğu belirlemez. Otomatik AI retry veya arka plan export kararı yok.

### Durumlar

- Validation, pending, stale preview, saved/save failed; güvenli retry ve korunmuş değerler.

**İlgili ticket’lar:** [13.01](../../../specs/mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md)

## 10.3 · Confirmation ve kapanış

**Artboard’lar**

- [ ] `10.3 · Confirmation · Cancel running job · 1440`
- [ ] `10.3 · Confirmation · Close project with running jobs · 1440`
- [ ] `10.3 · Confirmation · Leave unsaved changes · 1440` — Paper’da 06.1 kayıt akışıyla birlikte değerlendirilir; seçilen davranış gerektiriyorsa çizilir/korunur.

### İçerik ve eylemler

Export üzerine yazma artboard'u [09.3](09-png-export.md#093--re-export) tarafından çizilir; ortak onay çerçevesi instance'ı.

Dialog çerçevesi başlık, iş/Project/Candidate/Revision/dosya hedefi, etki, iptal ve adı açık onay. Job cancel biten adayları silmez, cancel pending gösterir. Proje kapanışı/uygulama tam kapanışı işlerin durması ve sonraki uzlaştırma etkisini söyler; kullanıcı kalmayı seçebilir. Kalıcılık kararı kaydedilmemiş düzenleme durumu gerektirirse (06.1), henüz kalıcılaşmamış sonucun etkisi açıklanır; kalma ve güvenli çıkış seçenekleri o kayıt modeline göre tasarlanır. Önceki kalıcı Source/Revision değişmez; koşulsuz discard yok. Export overwrite etkisi [09.3](09-png-export.md#093--re-export). Approval kimlik açıklaması [07](07-approval.md). Kalıcı asset silme/trash MVP dışı.

### Durumlar

- Job cancel, kapanış sırasında iş, koşullu kaydedilmemiş düzenleme; overwrite ve approval instance.

**İlgili ticket’lar:** [05.03](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md)

## 10.4 · Worker ve veri kurtarma

**Artboard’lar**

- [ ] `10.4 · Worker · Reconnecting · 1440`
- [ ] `10.4 · Recovery · Catalog and job reconciliation · 1440`
- [ ] `10.4 · Recovery · Recovered with uncertain request · 1440`

### İçerik ve eylemler

Electron işçisi yeniden başlatılıyor/IPC reconnect; önceki doğrulanmış veri varsa stale etiketi, mutasyon/AI gönderimi engelli; proje oturumuyla güncel snapshot alındıktan sonra UI yenilenir. AI connectivity hatası değil. Hata devam ederse açık tekrar bağlanma/yeniden açma; aynı isteği yeni iş diye otomatik gönderme. 03.04 iskelette uygulama/core sürümleri ve işçi yeniden başlatıldıktan sonra sürümün yeniden okunması gösterilebilir.

Proje sahipliği engeli için kanonik artboard [01.2](01-projects-and-import.md#012--createopen-project); ortak recovery çerçevesinde instance kullanılır. Sahiplik engeli koşullar düzelene dek kayıt, revizyon veya job başlatmaz; veri bozuk diye gösterilmez. Katalog rebuilding ve Job reconciliation ayrı; dosyalardaki doğrulanmış çıktı Source/Candidate olarak geri gelir, terminal bilinmiyorsa doğru uyarı; cihazın eski pending işi taşınan klasörden yeniden başlamaz. Tamamlandığında geçerli proje sahipliği ve job durumları ayrı güncellenir. Job ayrıntıları 05.4.

### Durumlar

- Worker reconnecting, recovery/katalog, belirsiz istek; sahiplik ve job durumları ilgili kanonik yüzeyler.

**İlgili ticket’lar:** [03.04](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/04-desktop-walking-skeleton.md) · [04.02](../../../specs/mvp-01-single-image-production/04-projects/tickets/02-enforce-single-writer-ownership.md) · [05.03](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) · [17.02](../../../specs/mvp-01-single-image-production/17-library/tickets/02-browse-the-project-gallery.md)

## 10.5 · Feedback & accessibility

**Artboard’lar**

- [ ] `10.5 · Feedback · Success with identity · 1440`
- [ ] `10.5 · Feedback · Error with recovery action · 1440`
- [ ] `10.5 · Keyboard · Focus dialog and return · TBD`

### İçerik ve eylemler

Başarı mesajları eylem ve nesne bazlı: Imported C-301, Approved A-01/R2, Exported E-02, değil "AI işi tamamlandı". Job/slot/candidate durumları toast ile kaybolmaz, kalıcı kendi yüzeyinde. Hata ID + kopyalanabilir tanı, secret/log içeriği yok. Kapalı AI eylemlerinde erişilebilir neden ve connection girişine klavye ile ulaşım. Native seçici ve dialog odak iadesi, görünür focus, ekran okuyucu için durum metni, yalnız renk/hover bağımlılığı yok. Klasör açma (01.1), aday seçme (05.3), job iptali (05.1/10.3) için Paper'da klavye adım notu; gerçek paket kabulü 21.03 ve accessibility CI.

### Durumlar

- Success/failed, erişilebilir disabled açıklaması, klavye odağı ve dialog dönüşü.

**İlgili ticket’lar:** [21.03](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

**Spec:** [03](../../../specs/mvp-01-single-image-production/03-codex-connection/spec.md) · [04](../../../specs/mvp-01-single-image-production/04-projects/spec.md) · [05](../../../specs/mvp-01-single-image-production/05-generation-jobs/spec.md) · [07](../../../specs/mvp-01-single-image-production/07-png-import/spec.md) · [13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · [17](../../../specs/mvp-01-single-image-production/17-library/spec.md) · [18](../../../specs/mvp-01-single-image-production/18-png-export/spec.md) · [21](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).
