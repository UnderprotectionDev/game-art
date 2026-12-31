# 17 · VFX

Ortak: [DS](../design-system.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Jobs/Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [Alfa aracı](../mvp-01-single-image-production/06-image-editor.md#064--background--alpha) · [Clip Editor](12-clip-editor-and-sprite-sheet.md). Şeffaf efekt üretimi, parça tekrar kullanımı ve alfa incelemesi.

**Yüzey sınırı:** 17.1 ortak Composer ve Jobs/Review bağlamında üretim ve parça seçimidir. 17.2 Image Editor alfa aracının iki zeminli inceleme varyantıdır. Oynatma ve paketleme 12, Godot teslimi 13 tarafından taşınır; ayrı efekt oynatıcısı çizilmez.

**Paper çizim durumu (31 Aralık 2026):** [17 · VFX](https://app.paper.design/file/01MABXDKBMW2SC4K06QXVGVJNY/Pa1) hazır. 17.1 ve 17.2 için sekizer ekran çizildi ve spec 39 ile uygulandı. 17.2’nin yeşil saçaklı örneği uygulamada bu hâliyle oluşmaz: çekirdek parça renklerini bilerek zemini ayırdığı için aynı sheet saçaksız açılır. Saçak, zeminin kenarı karışımla açıklanamayan bir renge boyadığı sheet’lerde görünür.

| Ekran | Ne çizilir |
| --- | --- |
| 17.1 · Effect generation and reusable parts | Büyü tarifi, kayıtlı parçalar, aday oynatma |
| 17.2 · Dual-background alpha review | Kar/mağara zemini, saçak temizliği, alfa |

## 17.1 · Effect generation and reusable parts

**Artboard’lar**

- [x] `17.1 · Generate · Spell description and project effect parts · 1440`
- [x] `17.1 · Generate · What’s sent before you spend · 1440`
- [x] `17.1 · Generate · No project part selected · 1440`
- [x] `17.1 · Review · Spell being drawn · 1440`
- [x] `17.1 · Review · Visible effect frames in playback · 1440`
- [x] `17.1 · Effect · Local opacity and scale variant · 1440`
- [x] `17.1 · Effect · Smaller scale breaks thin sparks · 1440`
- [x] `17.1 · Effect · Variant saved with its own source · 1440`

### İçerik ve eylemler

Büyü tarifini ve varsa seçilen kayıtlı bitmap parçalarını göster. Yeni adayın görünür karelerini oynat. Aynı projedeki glow, halka ve parıltı girdileri yeni efekt için tekrar seçilebilir. AI ile gelen sheet ve yerel ölçek/opaklık sonucu kendi kaynaklarıyla görünür.

### Durumlar

Proje parçası seçilmemiş veya seçili, AI işi sürüyor, aday incelemede, kayıtlı girdilerle yerel varyant hazır.

**İlgili ticket’lar** [39.01](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/01-generate-vfx-clips.md) · [39.02](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/02-reuse-vfx-components.md)

## 17.2 · Dual-background alpha review

**Artboard’lar**

- [x] `17.2 · Alpha Review · Source sheet and prepared frame · 1440`
- [x] `17.2 · Alpha Review · Same frame over snow and cave · 1440`
- [x] `17.2 · Alpha Review · Cutoff would erase the soft glow · 1440`
- [x] `17.2 · Alpha Review · Matte fringe before and after · 1440`
- [x] `17.2 · Alpha Review · Local preview updating · 1440`
- [x] `17.2 · Alpha Review · Cleaned too far, own colour lost · 1440`
- [x] `17.2 · Alpha Review · One transparent sheet in two loops · 1440`
- [x] `17.2 · Alpha Review · Offline with saved inputs · 1440`

### İçerik ve eylemler

Aynı kareyi ve oynatma konumunu kar ile mağara zemininde karşılaştır. Dış halkanın matte renk saçağını yerelde azaltırken glow’u, kopuk parıltıları ve kademeli alfayı koru. Kaynak ve hazırlanmış görünüm ayrı incelenir. İki zemin tek şeffaf sheet’i kullanır. Tek nesne binary-alpha, palet ve büyük bileşen temizliği kendiliğinden uygulanmaz. Godot doğrulamasında aynı sheet’in alfa ve süreleri kontrol edilir.

### Durumlar

Saçak görünür, yerel önizleme güncelleniyor, aşırı temizlemede yarı saydam ayrıntı kaybı veya iki zeminde incelemeye hazır. Kayıtlı girdilerle inceleme ve paketleme çevrimdışı çalışır.

**İlgili ticket’lar** [39.03](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/03-check-color-fringing-and-transparency-on-two-backgrounds.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [39](../../../specs/mvp-02-godot-game-assets/39-vfx/spec.md) · [24](../../../specs/mvp-02-godot-game-assets/24-sprite-sheet/spec.md)
