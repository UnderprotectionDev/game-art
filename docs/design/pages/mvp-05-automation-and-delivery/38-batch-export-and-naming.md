# 38 · Batch Export & Naming

Ortak: [DS](../design-system.md) · [Export Formats](37-export-formats.md) · [Library](../mvp-01-single-image-production/08-library-and-asset-detail.md) · [Godot Delivery](../mvp-02-godot-game-assets/13-godot-delivery.md). Bu sayfa teslim planını ve sonuç listesini toplar.

**Yüzey sınırı:** 38.1 teslim planındaki hedef dosya listesinde ad şablonu önizlemesidir; 38.2 aynı planın toplu dışa aktarma ve sonuç listesidir. Formatların önizleme ve doğrulaması [37](37-export-formats.md)’den, seçili onaylı Revision’lar Library’den gelir. Sabit Godot res:// yolları ve manifest kendi teslim akışında kalır.

**Paper çizim durumu (21 Aralık 2026):** [38 · Batch Export & Naming](https://app.paper.design/file/01MABXX9HKB9E09MBWNQ3V70BX/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 38.1 · Filename templates | Şablon önizlemesi, geçersiz ad, çakışma |
| 38.2 · Batch export | Seçili Revision’lar, formatlar, sonuç satırları, kısmi hata |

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
