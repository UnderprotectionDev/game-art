# 29 · Project Canvas & Memory

Ortak: [DS](../design-system.md) · [Bağlam seçimi](30-style-and-generation-context.md#302--review-and-pin-input-versions) · [Composer](../mvp-01-single-image-production/04-generation-composer.md). Proje öğeleri arasındaki ilişkiler ve kalıcı proje kuralları burada tutulur.

**Yüzey sınırı:** 29.1 Project Canvas ve 29.2 proje hafızası ayrı yüzeylerdir. Canvas proje öğeleri arasındaki ilişkileri gösterir; düğümden ilgili öğe açılır. Üretimde kullanılacak bağlamın seçimi 30.2 üzerinden yapılır; iş için yapılan seçim kalıcı kuralı değiştirmez.

**Paper çizim durumu (21 Aralık 2026):** [29 · Project Canvas & Memory](https://app.paper.design/file/01MABXWVCS8NVKZE601GFS8K1H/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 29.1 · Project canvas | Doküman, referans, not, görsel ve ihtiyaç ilişkileri |
| 29.2 · Project memory and rules | Kayıtlı kural, sürüm, sonraki işte seçim |

## 29.1 · Project canvas

**Artboard’lar**

- [ ] `29.1 · Project Canvas · Document, reference, visual and task relationships · 1440`
- [ ] `29.1 · Project Canvas · Reopened canvas and linked item inspection · 1440`

### İçerik ve eylemler

Doküman, referans, not, görsel ve ihtiyaç ilişkilerini bağla. Kullanıcı düğümden ilgili proje öğesini açar. İlişkiler projeye kaydolur. Katman ve konum kararları Paper’da değerlendirilir; React Flow teknik seçimi sabittir.

### Durumlar

Boş canvas, bağlı çalışma öğeleri, kaydetme ve yeniden açma.

**İlgili ticket** [71.01](../../../specs/mvp-04-project-memory-and-library/71-project-canvas/tickets/01-project-canvas.md)

## 29.2 · Project memory and rules

**Artboard’lar**

- [ ] `29.2 · Project Memory · Saved three-quarter camera rule · 1440`
- [ ] `29.2 · Project Memory · Rule available to a later job · 1440`

### İçerik ve eylemler

“Karakterler 3/4 açıdan çizilir” kuralını proje hafızasında kaydet ve yeniden aç. Sonraki ilgili üretimde kural seçilebilir. İş için seçim değişikliği kalıcı kuralı korur.

### Durumlar

Kayıtlı kural, sürüm ve Composer’dan seçilebilir bağlam.

**İlgili ticket’lar** [73.01](../../../specs/mvp-04-project-memory-and-library/73-project-memory/tickets/01-project-memory-and-rules.md) · [74.01](../../../specs/mvp-04-project-memory-and-library/74-generation-context/tickets/01-review-the-context-sent-to-a-job.md)

**Spec** [71](../../../specs/mvp-04-project-memory-and-library/71-project-canvas/spec.md) · [73](../../../specs/mvp-04-project-memory-and-library/73-project-memory/spec.md) · [74](../../../specs/mvp-04-project-memory-and-library/74-generation-context/spec.md)
