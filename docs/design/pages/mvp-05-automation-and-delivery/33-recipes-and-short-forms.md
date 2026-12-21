# 33 · Recipes & Short Forms

Ortak: [DS](../design-system.md) · [Generation Context](../mvp-04-project-memory-and-library/30-style-and-generation-context.md) · [Workflow Editor](34-workflow-editor.md). Kayıtlı ve uygulamayla gelen Recipe’ler aynı kısa formla tek çalıştırma için hazırlanır.

**Yüzey sınırı:** 33.1 kayıtlı ve hazır Recipe’lerin seçimidir; 33.2 seçilen Recipe’nin açtığı tek kısa formdur, hazır Recipe için ayrı form çizilmez. Gönderim girdileri [Generation Context](../mvp-04-project-memory-and-library/30-style-and-generation-context.md)’ten, adım yapısı ve sıra değişikliği [34](34-workflow-editor.md)’ten gelir.

**Paper çizim durumu (21 Aralık 2026):** [33 · Recipes & Short Forms](https://app.paper.design/file/01MABXX213T5E3QADYVT1A91BY/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 33.1 · Saved and built-in recipes | Kayıtlı sıra, hazır karakter–yürüyüş–sheet |
| 33.2 · Short form for one recipe run | Karakter alanı, referans ve kurallar, teslim, Başlat |

## 33.1 · Saved and built-in recipes

**Artboard’lar**

- [ ] `33.1 · Recipes · Saved character to cleanup to sheet sequence · 1440`
- [ ] `33.1 · Recipes · Built-in character to walk to sheet recipe · 1440`

### İçerik ve eylemler

Çalışan üretim, temizleme ve sheet zincirini reçete olarak kaydet. Yeniden açıldığında kayıtlı sıra ve teslim görünür. Hazır karakter–yürüyüş–sheet seçeneği aynı kısa formu açar.

### Durumlar

Kayıtlı ve hazır Recipe seçili, kısa form hazır veya uyumsuz girdi.

**İlgili ticket’lar** [82.01](../../../specs/mvp-05-automation-and-delivery/82-recipes/tickets/01-save-a-generation-sequence-as-a-recipe.md) · [82.03](../../../specs/mvp-05-automation-and-delivery/82-recipes/tickets/03-run-a-built-in-recipe-from-its-short-form.md)

## 33.2 · Short form for one recipe run

**Artboard’lar**

- [ ] `33.2 · Recipe Form · Goblin selected with context and planned deliverable · 1440`
- [ ] `33.2 · Recipe Form · New run and preserved Knight delivery · 1440`

### İçerik ve eylemler

Düzenlenebilir karakter alanı, gönderilecek referans sürümleri ve kurallar, seçili teslim ve Başlat eylemi. Her seçim tek Recipe Run’a aittir. Goblin sheet’i ayrı dosyaya yazılır. Kayıtlı Recipe, hazır varsayılanlar ve önceki Knight teslimi korunur.

### Durumlar

Bağlam gözden geçiriliyor, çalıştırma başladı veya yeni teslim hazır.

**İlgili ticket’lar** [82.02](../../../specs/mvp-05-automation-and-delivery/82-recipes/tickets/02-set-inputs-for-a-single-recipe-run.md) · [82.03](../../../specs/mvp-05-automation-and-delivery/82-recipes/tickets/03-run-a-built-in-recipe-from-its-short-form.md) · [83.02](../../../specs/mvp-05-automation-and-delivery/83-node-editor/tickets/02-choose-editable-inputs-and-the-deliverable.md)

**Spec** [82](../../../specs/mvp-05-automation-and-delivery/82-recipes/spec.md) · [83](../../../specs/mvp-05-automation-and-delivery/83-node-editor/spec.md)
