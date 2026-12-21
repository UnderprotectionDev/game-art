# 34 · Workflow Editor

Ortak: [DS](../design-system.md) · [Project Canvas](../mvp-04-project-memory-and-library/29-project-canvas-and-memory.md) · [Recipes](33-recipes-and-short-forms.md) · [Workflow Runs](35-workflow-runs-and-approvals.md). Workflow Editor adım yapılandırması içindir: düğümler bağlanır, kısa form girdisi ve teslim seçilir.

**Yüzey sınırı:** 34.1 ve 34.2 aynı Workflow Editor’ın odaklarıdır (düğüm yapılandırma ve kısa form yayımlama). Proje öğeleri arasındaki ilişkiler [Project Canvas](../mvp-04-project-memory-and-library/29-project-canvas-and-memory.md)’ta kalır; iş durumları mevcut Jobs yüzeyinde [35](35-workflow-runs-and-approvals.md) üzerinden, kısa formun kendisi [33](33-recipes-and-short-forms.md)’te çizilir. Yürütme kuralları Rust core’a aittir.

**Paper çizim durumu (21 Aralık 2026):** [34 · Workflow Editor](https://app.paper.design/file/01MABXX3G2K0QJNJJP4P71S4E7/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 34.1 · Build and run a workflow | Üretme, temizleme, paketleme düğümleri; bağımlılıklar |
| 34.2 · Publish short-form inputs and deliverable | Düzenlenebilir girdi, teslim, kısa form önizlemesi |

## 34.1 · Build and run a workflow

**Artboard’lar**

- [ ] `34.1 · Workflow Editor · Attack generation, cleanup and packing nodes · 1440`
- [ ] `34.1 · Workflow Editor · Reordered nodes with updated dependencies · 1440`

### İçerik ve eylemler

Üretme, temizleme ve paketleme düğümlerini bağla. Düğüm inspector’ında girdi ve çıktı ilişkileri görünür. Değişen sırayı çalıştırınca Job kaydı yeni bağımlılıkları gösterir. Yürütme kuralları Rust core’a aittir.

### Durumlar

Seçili düğüm, düzenlenen bağlantı, hazır veya çalıştırmayı engelleyen eksik girdi.

**İlgili ticket’lar** [81.01](../../../specs/mvp-05-automation-and-delivery/81-job-dependencies/tickets/01-job-dependencies.md) · [83.01](../../../specs/mvp-05-automation-and-delivery/83-node-editor/tickets/01-build-and-run-a-node-based-workflow.md)

## 34.2 · Publish short-form inputs and deliverable

**Artboard’lar**

- [ ] `34.2 · Workflow Editor · Character editable and attack sheet chosen · 1440`
- [ ] `34.2 · Workflow Editor · Saved Recipe previews the short form · 1440`

### İçerik ve eylemler

Çalışan zincir kaydedilirken karakter kısa form girdisi, saldırı sheet’i teslim olarak seçilir. Kayıtta adımlar, seçilen girdi ve teslim korunur. Daha sonra sıra değişikliği Workflow Editor üzerinden yapılır.

### Durumlar

Düzenlenebilir alan ve teslim seçiliyor, kayıtlı Recipe ve kısa form önizlemesi.

**İlgili ticket’lar** [82.01](../../../specs/mvp-05-automation-and-delivery/82-recipes/tickets/01-save-a-generation-sequence-as-a-recipe.md) · [83.02](../../../specs/mvp-05-automation-and-delivery/83-node-editor/tickets/02-choose-editable-inputs-and-the-deliverable.md)

**Spec** [81](../../../specs/mvp-05-automation-and-delivery/81-job-dependencies/spec.md) · [82](../../../specs/mvp-05-automation-and-delivery/82-recipes/spec.md) · [83](../../../specs/mvp-05-automation-and-delivery/83-node-editor/spec.md)
