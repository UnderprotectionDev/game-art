# 18 · Character Art

Ortak: [DS](../design-system.md) · [Character Card](../mvp-02-godot-game-assets/15-references-and-character.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Jobs/Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [Onay](../mvp-01-single-image-production/07-approval.md). Karakterin portre, ekipman ve eşya görselleri üretilir; Character Card bağlı görselleri toplar.

**Yüzey sınırı:** 18.1 portre/ifade incelemesi, 18.2 ekipman katmanı, 18.3 eşya kompozisyonu ve Variant yüzeyidir. Adaylar ortak Composer, Review ve Approval üzerinden seçilir; ayrı üretim veya onay ekranı çizilmez. Hareketli pelerin 20.1’in klip varyantına aittir.

**Paper çizim durumu (21 Aralık 2026):** [18 · Character Art](https://app.paper.design/file/01MABXW9V2MJJ9MTJSMKX13SYC/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 18.1 · Portraits and expressions | Portre ve ifade şeridi, ifade başına onay |
| 18.2 · Equipment layers | Omuza hizalı pelerin, katman aç/kapat |
| 18.3 · Item composition and variants | Şövalye + kılıç bileşimi, kış Variant’ı |

## 18.1 · Portraits and expressions

**Artboard’lar**

- [ ] `18.1 · Portrait Review · Knight portrait and expression strip · 1440`
- [ ] `18.1 · Portrait Review · One approved expression and pending siblings · 1440`

### İçerik ve eylemler

Aynı onaylı şövalye referansından portre ve ifade setini göster. Her görsel ayrı incelenir ve kullanılabilir bir görsel olarak onaylanır. Bir ifadenin onayı diğerlerinin durumunu değiştirmez.

### Durumlar

Aday bekliyor, ayrı onaylı ifade, reddedilen ifade.

**İlgili ticket** [40.01](../../../specs/mvp-03-art-production-and-editing/40-portrait-expressions/tickets/01-portrait-and-expression-set.md)

## 18.2 · Equipment layers

**Artboard’lar**

- [ ] `18.2 · Equipment · Cape aligned on Knight shoulder · 1440`
- [ ] `18.2 · Equipment · Body and cape visibility comparison · 1440`

### İçerik ve eylemler

Aynı gövde üzerinde hizalı pelerin katmanını ayrı önizle ve aç/kapat. Omuz hizası ve öndeki kolun katman sırası birlikte incelenir. Hareketli pelerin [20.1](20-motion-tools.md) içindeki klip varyantına gider.

### Durumlar

Hizalı katman, omuz/örtüşme sorunu, ayrı katman kaydı. Hizalama ve katman sırası 41.03 deneyine bağlıdır.

**İlgili ticket’lar** [41.01](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/tickets/01-align-an-equipment-layer.md) · [41.03](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/tickets/03-evaluate-the-equipment-layer-method.md)

## 18.3 · Item composition and variants

**Artboard’lar**

- [ ] `18.3 · Composition · Approved Knight and sword to composite Candidate · 1440`
- [ ] `18.3 · Composition · Winter variant with source lineage · 1440`

### İçerik ve eylemler

Onaylı kılıç ve şövalye kaynaklarını ayrı açılabilir göster. Eldeki yerleşimden yeni Candidate oluşur ve Review’da incelenir. Onaylanırsa ortaya çıkan Asset, Character Card’a ilgili öğe olarak bağlanabilir. Kış görünümü kaynak ilişkisiyle ayrı Asset olarak onaylanır.

### Durumlar

İki kaynak seçili, uygun yerleşim inceleniyor, bağımsız Variant onaylı.

**İlgili ticket’lar** [42.01](../../../specs/mvp-03-art-production-and-editing/42-item-character-composition/tickets/01-item-and-character-composition.md) · [43.01](../../../specs/mvp-03-art-production-and-editing/43-variant-reskin/tickets/01-asset-variants-and-reskins.md)

**Spec** [40](../../../specs/mvp-03-art-production-and-editing/40-portrait-expressions/spec.md) · [41](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/spec.md) · [42](../../../specs/mvp-03-art-production-and-editing/42-item-character-composition/spec.md) · [43](../../../specs/mvp-03-art-production-and-editing/43-variant-reskin/spec.md)
