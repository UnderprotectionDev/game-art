# 19 · Production Composer

Ortak: [DS](../design-system.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Jobs/Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md). Generation Composer ve Jobs & Candidate Review’ı yeni üretim girdileri, aşamalı iş ve paket incelemesiyle genişletir.

**Yüzey sınırı:** 19.1 ve 19.2 04 Composer formunun genişlemeleridir; üretim girdileri formda kalır. 19.3 araç ve turn durumunu 05’in Job Detail’ında gösterir. 19.4 tek brief’ten çıkan adayların paket incelemesidir; reçeteli ilk örnek onayı MVP 5’te Workflow Runs yüzeyine aittir.

**Paper çizim durumu (21 Aralık 2026):** [19 · Production Composer](https://app.paper.design/file/01MABXWAMCH2PGPS6VV09XZR22/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 19.1 · Sketch and presets | Eskiz referansı, proje stili, kayıtlı preset |
| 19.2 · Prompt and quality controls | Özgün/iyileştirilmiş/gönderilen prompt, kalite durumu |
| 19.3 · Staged generation | Item/turn olayları, final PNG, taslak/refine işleri |
| 19.4 · Asset pack | Tek brief, set halinde eşya adayları |

## 19.1 · Sketch and presets

**Artboard’lar**

- [ ] `19.1 · Generate · Imported villager sketch and project style · 1440`
- [ ] `19.1 · Generate · 32 px hero preset loaded · 1440`
- [ ] `19.1 · Generate · Legacy preset with unsupported options · 1440`

### İçerik ve eylemler

Kâğıt eskizini referans olarak aç, proje stilini ve gönderilecek girdiyi göster. Adlandırılmış preset Target Size ve destekli form seçeneklerini saklar. Yükleme alanları doldurur, kullanıcı üretimi kendisi başlatır.

### Durumlar

Eskiz kaynağı korunmuş, kayıtlı preset yüklenmiş, eski preset’in gönderilemeyen alanları görünür.

**İlgili ticket’lar** [44.01](../../../specs/mvp-03-art-production-and-editing/44-sketch-generation/tickets/01-image-generation-from-sketches.md) · [45.01](../../../specs/mvp-03-art-production-and-editing/45-generation-presets/tickets/01-generation-presets.md)

## 19.2 · Prompt and quality controls

**Artboard’lar**

- [ ] `19.2 · Generate · Original, improved and sent prompt · 1440`
- [ ] `19.2 · Generate · Native quality unavailable with local refinement · 1440`

### İçerik ve eylemler

Kullanıcının tarifi, iyileştirilmiş tarif ve “Kask olmasın” bilgisinin yansıdığı gönderilecek prompt incelenir. Native kalite kontrolü kapalı ve normal üretim kullanılabilir. Ayrıntı tarifi ve yerel grid/palet/HD işlemleri ayrı eylemlerdir.

### Durumlar

Öneri düzenleniyor, normal üretim hazır, yerel önizleme. Prompt dönüşümü 60.02 deneyine bağlıdır.

**İlgili ticket’lar** [60.01](../../../specs/mvp-03-art-production-and-editing/60-prompt-enhancement/tickets/01-prompt-enhancement-and-unwanted-elements.md) · [60.02](../../../specs/mvp-03-art-production-and-editing/60-prompt-enhancement/tickets/02-decide-how-unwanted-elements-become-prompt-text.md) · [61.01](../../../specs/mvp-03-art-production-and-editing/61-quality-level/tickets/01-quality-level-selection.md)

## 19.3 · Staged generation

**Artboard’lar**

- [ ] `19.3 · Job Detail · Actual item activity and final PNG · 1440`
- [ ] `19.3 · Job Detail · Final artifact ready while turn is unresolved · 1440`
- [ ] `19.3 · Job Detail · Explicit draft and refine jobs · 1440`

### İçerik ve eylemler

Gerçek item ve turn olayları, doğrulanmış final PNG ve işin yaşam döngüsü aynı Job Detail’da okunur. Terminal olay gecikirse dosya korunur ve iş tamamlandı sayılmaz. Taslak ve refine iki açık kullanıcı isteğiyle bağımsız işler olarak açılır.

### Durumlar

Native ara görüntü kapalı, gerçek iş ilerliyor, final hazır veya terminal sonuç belirsiz.

**İlgili ticket** [62.01](../../../specs/mvp-03-art-production-and-editing/62-staged-generation/tickets/01-staged-generation.md)

## 19.4 · Asset pack

**Artboard’lar**

- [ ] `19.4 · Pack Review · One brief and related item candidates · 1440`
- [ ] `19.4 · Pack Review · Missing or rejected item in pack review · 1440`

### İçerik ve eylemler

Tek brief’ten uyumlu eşya adaylarını set olarak incele. Her adayın durumu ve ortak brief görünür. Reçeteli ilk örnek onayı MVP 5’te Workflow Runs yüzeyine aittir.

### Durumlar

Kısmi paket, inceleme bekleyen veya reddedilen aday.

**İlgili ticket** [63.01](../../../specs/mvp-03-art-production-and-editing/63-pack-generation/tickets/01-asset-pack-generation.md)

**Spec** [44](../../../specs/mvp-03-art-production-and-editing/44-sketch-generation/spec.md) · [45](../../../specs/mvp-03-art-production-and-editing/45-generation-presets/spec.md) · [60](../../../specs/mvp-03-art-production-and-editing/60-prompt-enhancement/spec.md) · [61](../../../specs/mvp-03-art-production-and-editing/61-quality-level/spec.md) · [62](../../../specs/mvp-03-art-production-and-editing/62-staged-generation/spec.md) · [63](../../../specs/mvp-03-art-production-and-editing/63-pack-generation/spec.md)
