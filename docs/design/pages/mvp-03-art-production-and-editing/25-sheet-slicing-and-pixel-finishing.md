# 25 · Sheet Slicing & Pixel Finishing

Ortak: [DS](../design-system.md) · [Image Editor](../mvp-01-single-image-production/06-image-editor.md) · [Onay](../mvp-01-single-image-production/07-approval.md) · [PNG Export](../mvp-01-single-image-production/09-png-export.md). Düzensiz sprite sheet kesimi ve yerel piksel bitirme.

**Yüzey sınırı:** Image Editor yerel aracı, Approval ve PNG Export onaylı çıktı bağlamını taşır. 25.1 düzensiz sheet kesimi, 25.2 aynı Candidate üzerindeki yerel görünüm ayarlarıdır.

**Paper çizim durumu (21 Aralık 2026):** [25 · Sheet Slicing & Pixel Finishing](https://app.paper.design/file/01MABXWN6MGVFTBPWNS76HPRWM/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 25.1 · Irregular sprite sheet slicing | Önerilen kesimler, elle sahiplik, ayrı PNG’ler |
| 25.2 · Outlines, shadows and dithering | Kontur, gölge, dithering önce/sonra |

## 25.1 · Irregular sprite sheet slicing

**Artboard’lar**

- [ ] `25.1 · Slice · Potion, detached sparkle and touching key · 1440`
- [ ] `25.1 · Slice · Manual ownership and exact reassembly · 1440`
- [ ] `25.1 · Slice · Separate transparent PNG previews · 1440`

### İçerik ve eylemler

Önerilen kesimleri düzenle. Parıltıyı iksirle grupla, temas eden anahtarın sınırını işaretle. Görünür RGBA sahipliği, aynı konum, transparan padding ve yeniden birleşim kontrol edilir. Eşik/noise kaybı açık gösterilir.

### Durumlar

Belirsiz sahiplik, elle düzeltilmiş grup veya ayrı PNG’ler incelemede.

**İlgili ticket** [64.01](../../../specs/mvp-03-art-production-and-editing/64-irregular-sheet-slicing/tickets/01-irregular-sprite-sheet-slicing.md)

## 25.2 · Outlines, shadows and dithering

**Artboard’lar**

- [ ] `25.2 · Pixel Finish · Outline and shadow on prepared candidate · 1440`
- [ ] `25.2 · Pixel Finish · Dithering before and after · 1440`

### İçerik ve eylemler

Kontur, gölge ve dithering aynı Candidate üzerinde yerel görünüm ayarlarıdır. Önce/sonra incelemesi onay öncesi sonucu gösterir. Source korunur.

### Durumlar

Önizleme hazır, ayar geçersiz veya düzeltme/Approval bekliyor. Yerel işlem çevrimdışı çalışır.

**İlgili ticket** [65.01](../../../specs/mvp-03-art-production-and-editing/65-outline-shadow-dither/tickets/01-outlines-shadows-and-dithering.md)

**Spec** [64](../../../specs/mvp-03-art-production-and-editing/64-irregular-sheet-slicing/spec.md) · [65](../../../specs/mvp-03-art-production-and-editing/65-outline-shadow-dither/spec.md)
