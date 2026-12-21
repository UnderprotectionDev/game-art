# 17 · VFX

[Paper dosyası](https://app.paper.design/file/01MABXDKBMW2SC4K06QXVGVJNY/Pa1) hazır, ekran artboard’ları planlandı. Üretim ortak [Composer](../mvp-01-single-image-production/04-generation-composer.md) ve [Jobs/Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) bağlamını kullanır. [Clip Editor ve Sprite Sheet](12-clip-editor-and-sprite-sheet.md) oynatma ve paketlemeyi taşır. [Image Editor alfa aracı](../mvp-01-single-image-production/06-image-editor.md#064--background--alpha) ortak inceleme desenidir.

## 17.1 · Effect generation and reusable parts

**Artboard’lar**

- [ ] `17.1 · Generate · Spell description and project effect parts · 1440`
- [ ] `17.1 · Review · Visible effect frames in playback · 1440`
- [ ] `17.1 · Effect · Local opacity and scale variant · 1440`

### İçerik ve eylemler

Büyü tarifini ve varsa seçilen kayıtlı bitmap parçalarını göster. Yeni adayın görünür karelerini oynat. Aynı projedeki glow, halka ve parıltı girdileri yeni efekt için tekrar seçilebilir. AI ile gelen sheet ve yerel ölçek/opaklık sonucu kendi kaynaklarıyla görünür.

### Durumlar

Proje parçası seçilmemiş veya seçili, AI işi sürüyor, aday incelemede, kayıtlı girdilerle yerel varyant hazır.

**İlgili ticket’lar** [39.01](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/01-generate-vfx-clips.md) · [39.02](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/02-reuse-vfx-components.md)

## 17.2 · Dual-background alpha review

**Artboard’lar**

- [ ] `17.2 · Alpha Review · Same frame over snow and cave · 1440`
- [ ] `17.2 · Alpha Review · Matte fringe before and after · 1440`
- [ ] `17.2 · Alpha Review · One transparent sheet in two loops · 1440`

### İçerik ve eylemler

Aynı kareyi ve oynatma konumunu kar ile mağara zemininde karşılaştır. Dış halkanın matte renk saçağını yerelde azaltırken glow’u, kopuk parıltıları ve kademeli alfayı koru. Kaynak ve hazırlanmış görünüm ayrı incelenir. İki zemin tek şeffaf sheet’i kullanır. Tek nesne binary-alpha, palet ve büyük bileşen temizliği kendiliğinden uygulanmaz. Godot doğrulamasında aynı sheet’in alfa ve süreleri kontrol edilir.

### Durumlar

Saçak görünür, yerel önizleme güncelleniyor, aşırı temizlemede yarı saydam ayrıntı kaybı veya iki zeminde incelemeye hazır. Kayıtlı girdilerle inceleme ve paketleme çevrimdışı çalışır.

**İlgili ticket’lar** [39.03](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/03-check-color-fringing-and-transparency-on-two-backgrounds.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [39](../../../specs/mvp-02-godot-game-assets/39-vfx/spec.md) · [24](../../../specs/mvp-02-godot-game-assets/24-sprite-sheet/spec.md)
