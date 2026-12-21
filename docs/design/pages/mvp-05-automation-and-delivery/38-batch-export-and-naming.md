# 38 · Batch Export & Naming

[Paper dosyası](https://app.paper.design/file/01MABXX9HKB9E09MBWNQ3V70BX/Pa1) hazır, ekran artboard’ları planlandı. [Export Formats](37-export-formats.md) formatların önizleme ve doğrulamasını, Library seçili onaylı Revision’ları sağlar. Bu sayfa teslim planını ve sonuç listesini toplar.

## 38.1 · Filename templates

**Artboard’lar**

- [ ] `38.1 · Naming · Template preview for numbered Knight frames · 1440`
- [ ] `38.1 · Naming · Invalid or colliding output names · 1440`

### İçerik ve eylemler

Adlandırma şablonunu hedef dosya listesinde önizle. `knight_walk_01.png` gibi sıra numarası dosya adına yansır. Asset/Revision kimliği teslim planında korunur. Çakışma çözümü ve şablon söz dizimi Paper’da ilgili teslim davranışıyla doğrulanır. Sabit Godot res:// yolları ve manifest kendi teslim akışında kalır.

### Durumlar

Geçerli ad, geçersiz değer veya hedefte çakışma.

**İlgili ticket** [92.01](../../../specs/mvp-05-automation-and-delivery/92-naming-templates/tickets/01-filename-templates.md)

## 38.2 · Batch export

**Artboard’lar**

- [ ] `38.2 · Batch Export · Selected approved revisions and requested formats · 1440`
- [ ] `38.2 · Batch Export · Result rows matched to source and actual paths · 1440`
- [ ] `38.2 · Batch Export · Partial failure with successful outputs · 1440`

### İçerik ve eylemler

Seçili onaylı Revision’ları ve hedef formatları listele. Atlas/JSON, PNG dizisi ve GIF aynı açık dışa aktarma işleminde ilgili format yazıcılarına yönlenir. Her sonuç kaynak Revision, biçim ve gerçek hedef yoluyla izlenir.

### Durumlar

Hazır plan, işleniyor, doğrulanmış çıktı veya dosya bazlı hata.

**İlgili ticket’lar** [92.01](../../../specs/mvp-05-automation-and-delivery/92-naming-templates/tickets/01-filename-templates.md) · [93.01](../../../specs/mvp-05-automation-and-delivery/93-batch-export/tickets/01-batch-export.md)

**Spec** [92](../../../specs/mvp-05-automation-and-delivery/92-naming-templates/spec.md) · [93](../../../specs/mvp-05-automation-and-delivery/93-batch-export/spec.md)
