# 27 · Design Document & Asset Tasks

Ortak: [DS](../design-system.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Jobs](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [Arşiv eşleşmesi](28-external-archive.md#282--compare-and-import-a-selected-version). Proje dokümanı ve Asset Task List, proje planlama yüzeyidir.

**Yüzey sınırı:** 27.1 proje dokümanı, 27.2 Asset Task List yüzeyidir; dokümandan çıkarılan ve kullanıcının girdiği ihtiyaçlar aynı listede izlenir. Üretim mevcut Generation Composer ve Jobs ekranlarının görev bağlamıyla açılmasıyla yapılır. Arşiv adaylarının incelenmesi 28.2 kapsamındadır.

**Paper çizim durumu (21 Aralık 2026):** [27 · Design Document & Asset Tasks](https://app.paper.design/file/01MABXWRCQZ3B2GR3KCDWF4QZB/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 27.1 · Design document | Oyun fikri, görsel ihtiyaçlar, kayıtlı sürüm |
| 27.2 · Asset task progress and fulfillment | İhtiyaç durumu, bağlı Job/Revision, üretim başlatma |

## 27.1 · Design document

**Artboard’lar**

- [ ] `27.1 · Design Document · Game concept and visual needs · 1440`
- [ ] `27.1 · Design Document · Saved document version reopened · 1440`

### İçerik ve eylemler

Oyun fikrini ve görsel ihtiyaçları düzenle. Kaydedilmiş dokümanın metni ve sürümü proje yeniden açıldığında görünür. Dokümandan çıkarılan ihtiyaçlar Asset Task List’te izlenir; kullanıcı girdisiyle de ihtiyaç oluşturulur. Dokümandan çıkarma yöntemini 68.01 belirlemediği için bağlantı gereksinimi ve hata durumları çizim sırasında yönteme göre netleştirilir.

### Durumlar

Düzenleniyor, kaydedilmiş sürüm veya boş doküman.

**İlgili ticket’lar** [67.01](../../../specs/mvp-04-project-memory-and-library/67-design-document/tickets/01-design-document.md) · [68.01](../../../specs/mvp-04-project-memory-and-library/68-asset-task-list/tickets/01-create-an-asset-task-list.md)

## 27.2 · Asset task progress and fulfillment

**Artboard’lar**

- [ ] `27.2 · Asset Tasks · Goblin walk and attack in the task list · 1440`
- [ ] `27.2 · Asset Tasks · Start generation for open attack · 1440`
- [ ] `27.2 · Asset Tasks · Approved walk fulfills the task without generation · 1440`

### İçerik ve eylemler

İhtiyaç kimliği, durumu ve varsa bağlantılı Job veya onaylı Revision ayrı okunur. Açık saldırı işi mevcut Composer’ı bağlamla açar. Uygun onaylı yürüyüş seçilince ilgili ihtiyaç karşılanır ve yeni Generation Job açılmaz. Arşiv adaylarına [28.2](28-external-archive.md) üzerinden geçilir.

### Durumlar

Yapılacak, üretildi, onaylandı; seçili ihtiyaçta eşleşen/eksik Revision.

**İlgili ticket’lar** [68.01](../../../specs/mvp-04-project-memory-and-library/68-asset-task-list/tickets/01-create-an-asset-task-list.md) · [68.02](../../../specs/mvp-04-project-memory-and-library/68-asset-task-list/tickets/02-start-generation-from-an-asset-task.md) · [68.03](../../../specs/mvp-04-project-memory-and-library/68-asset-task-list/tickets/03-fulfill-an-asset-task-with-an-approved-revision.md)

**Spec** [67](../../../specs/mvp-04-project-memory-and-library/67-design-document/spec.md) · [68](../../../specs/mvp-04-project-memory-and-library/68-asset-task-list/spec.md)
