# 24 · Image Transformations

Ortak: [DS](../design-system.md) · [Image Editor](../mvp-01-single-image-production/06-image-editor.md) · [AI Prompt Edit](../mvp-01-single-image-production/04-generation-composer.md) · [Onay](../mvp-01-single-image-production/07-approval.md). Maskeli yerel düzenleme, AI prompt dönüşümleri ve büyütme.

**Yüzey sınırı:** Image Editor, AI Prompt Edit ve Approval işlemin türüne göre kullanılır: 24.1 yerel maskeli düzenleme, 24.2 tek AI Edit akışındaki dönüşümler, 24.3 büyütme ve yerel karşılaştırmadır. Source, hazırlanan Candidate ve onaylı Revision kimlikleri görünür kalır.

**Paper çizim durumu (21 Aralık 2026):** [24 · Image Transformations](https://app.paper.design/file/01MABXWJDRJ6AGM36B3S16MGBV/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 24.1 · Local masked edit | Miğfer maskesi, RGB-only iksir, hizalama engeli |
| 24.2 · AI prompt transformations | Kenar genişletme, ışık, tabela metni, onarım |
| 24.3 · Upscale and local comparison | AI/klasik/hibrit büyütme, exact 2K/4K çıktı |

## 24.1 · Local masked edit

**Artboard’lar**

- [ ] `24.1 · Mask Edit · Helmet mask and aligned full-image candidate · 1440`
- [ ] `24.1 · Mask Edit · RGB-only potion and preserved alpha · 1440`
- [ ] `24.1 · Mask Edit · Insufficient alignment or coverage · 1440`

### İçerik ve eylemler

Tam görsel AI prompt edit adayını kaynakla hizala. 32 px miğferde yalnız seçim içini birleştir; 64 px RGB-only iksirde kaynak alfa ve seçim dışı RGBA korunur. Düz birleştirme ve sınır düzeltmesini karşılaştır. Native maske kapalıdır; kaynak, aday, maske ve dönüşüm kayıtları ayrıdır.

### Durumlar

Geçerli seçim, yetersiz örtü/hizalama, onay bekleyen yerel sonuç. Kayıtlı adayla çevrimdışı ve sıfır yeni AI isteği.

**İlgili ticket** [58.01](../../../specs/mvp-03-art-production-and-editing/58-masked-edit/tickets/01-masked-region-editing.md)

## 24.2 · AI prompt transformations

**Artboard’lar**

- [ ] `24.2 · AI Edit · Forest canvas extension and added edge · 1440`
- [ ] `24.2 · AI Edit · Evening light candidate comparison · 1440`
- [ ] `24.2 · AI Edit · Translated sign and restored illustration · 1440`
- [ ] `24.2 · AI Edit · AI action unavailable offline · 1440`

### İçerik ve eylemler

Aynı AI Edit akışında genişletilecek kenar/miktar, ışık tarifi, tabela metni/dili veya onarım tarifi görünür. Kaynak ve yeni Candidate karşılaştırılır. Kullanıcı sonucu aynı Asset’e düzeltme olarak onaylarsa yeni bir Revision oluşur. Source ve önceki onaylı Revision korunur.

### Durumlar

AI bağlantısı gerekiyor, iş sürüyor, candidate hazır veya görsel inceleme gerekiyor.

**İlgili ticket’lar** [59.01](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/tickets/01-extend-the-canvas.md) · [59.02](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/tickets/02-change-the-lighting.md) · [59.03](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/tickets/03-edit-text-in-an-image.md) · [59.05](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/tickets/05-restore-and-denoise-an-image.md)

## 24.3 · Upscale and local comparison

**Artboard’lar**

- [ ] `24.3 · Upscale · Old illustration and AI detail candidate · 1440`
- [ ] `24.3 · Upscale · Classical, learned and hybrid local previews · 1440`
- [ ] `24.3 · Upscale · Exact 2K or 4K prepared output · 1440`

### İçerik ve eylemler

Kaynak ölçüsü, aday, hedef ve alfa ayrı görünür. Codex ile AI büyütme, kayıtlı kaynak üzerinde klasik örnekleme ve model hazırsa yerel öğrenilmiş/hibrit karşılaştırma ayrı girişlerdir. Aynı hedefte kaynak sadakati ve görünüm incelenir. 59.04’teki bağlantı koşulunun hangi yola uygulandığı çizimde açık tutulur.

### Durumlar

AI bağlantısı engeli, yerel model kullanılamıyor, destekli yerel önizleme, doğrulanmış exact 2K/4K PNG veya inceleme bekleyen tahmini detay.

**İlgili ticket’lar** [59.04](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/tickets/04-upscale-an-image-with-ai.md) · [61.01](../../../specs/mvp-03-art-production-and-editing/61-quality-level/tickets/01-quality-level-selection.md)

**Spec** [58](../../../specs/mvp-03-art-production-and-editing/58-masked-edit/spec.md) · [59](../../../specs/mvp-03-art-production-and-editing/59-ai-image-edits/spec.md) · [61](../../../specs/mvp-03-art-production-and-editing/61-quality-level/spec.md)
