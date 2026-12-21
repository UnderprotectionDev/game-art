# 35 · Workflow Runs & Approvals

[Paper dosyası](https://app.paper.design/file/01MABXX51VYW8D1FY93NCN348E/Pa1) hazır, ekran artboard’ları planlandı. [Jobs & Candidate Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) ve [ortak durumlar](../mvp-01-single-image-production/10-shared-dialogs-and-states.md), Recipe Run ve adım bağlamıyla kullanılır.

## 35.1 · Dependencies and intermediate approval

**Artboard’lar**

- [ ] `35.1 · Workflow Run · Animation tied to a running character job · 1440`
- [ ] `35.1 · Workflow Run · Animation waiting on character generation · 1440`
- [ ] `35.1 · Workflow Run · Intermediate result rejected and retried · 1440`
- [ ] `35.1 · Workflow Run · Approved result unblocks dependent jobs · 1440`

### İçerik ve eylemler

Reçete dışında yürüyen karakter işini animasyon önkoşulu olarak bağlama yeri Composer ve Jobs üzerinde değerlendirilir. Bağlı işin neden beklediğini ve hangi önceki adımın çıktısını kullanacağını göster. Proje kapanıp açılsa da bekleyen iş korunur. Ara sonuç reddedilirse yalnız ilgili adım yeniden açılır. Onaydan sonra bağlı işler bir kez gönderilir.

### Durumlar

Önkoşul bekleniyor, ara sonuç incelemede, reddedildi veya bağlı adım çalışıyor.

**İlgili ticket’lar** [81.01](../../../specs/mvp-05-automation-and-delivery/81-job-dependencies/tickets/01-job-dependencies.md) · [84.01](../../../specs/mvp-05-automation-and-delivery/84-step-approval/tickets/01-intermediate-step-approval.md)

## 35.2 · First sample in a conditional batch

**Artboard’lar**

- [ ] `35.2 · Batch Run · Chest at 1× with 32 px validation · 1440`
- [ ] `35.2 · Batch Run · Only chest retried, nine items held · 1440`
- [ ] `35.2 · Batch Run · Chest approved and nine jobs released · 1440`

### İçerik ve eylemler

On eşyadan önce sandık hazırlanır. Ayşe onay öncesinde PNG’yi 1:1 inceler ve gerçek 32 × 32 px boyutu kontrol eder. Konturu değiştirip yalnız sandığı yeniler. Diğer dokuz iş onayı bekler. Onaylanan sandık pakette bir kez yer alır ve kalan dokuz iş onaylanan sandığın güncel ayarlarıyla başlar.

### Durumlar

Örnek incelemede, tek örnek ret/yeniden deneme, onay ve paket ilerliyor.

**İlgili ticket** [85.01](../../../specs/mvp-05-automation-and-delivery/85-batch-flow/tickets/01-batch-and-conditional-workflows.md)

## 35.3 · Resume from existing artifacts

**Artboard’lar**

- [ ] `35.3 · Workflow Run · Reopen failed packing with reusable frames · 1440`
- [ ] `35.3 · Workflow Run · Resume packing without a new AI request · 1440`
- [ ] `35.3 · Workflow Run · Changed inputs or corrupt or uncertain artifact · 1440`

### İçerik ve eylemler

Kaydedilmiş Recipe Run’da paketleme hatası, geçerli kareler ve devam edecek adım görünür. Eşleşen girdi, artifact SHA ve işleme sürümünde yalnız paketleme çalışır. Değişen referans/palet veya eksik ara dosya etkilenen adımları geçersiz kılar. Bozuk ve sonuç belirsiz kayıt açık kullanıcı kararı ister.

### Durumlar

Kısmi başarı, yeniden kullanılabilir sonuç, geçersiz adım ve sonucu belirsiz turn.

**İlgili ticket** [86.01](../../../specs/mvp-05-automation-and-delivery/86-recipe-resume/tickets/01-resuming-a-recipe-run.md)

**Spec** [81](../../../specs/mvp-05-automation-and-delivery/81-job-dependencies/spec.md) · [84](../../../specs/mvp-05-automation-and-delivery/84-step-approval/spec.md) · [85](../../../specs/mvp-05-automation-and-delivery/85-batch-flow/spec.md) · [86](../../../specs/mvp-05-automation-and-delivery/86-recipe-resume/spec.md)
