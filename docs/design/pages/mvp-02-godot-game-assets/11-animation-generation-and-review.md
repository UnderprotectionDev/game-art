# 11 · Animation Generation & Review

[Paper dosyası](https://app.paper.design/file/01MABXD69NKTHR28M5NVPEZ6CS/Pa1) hazır, ekran artboard’ları planlandı. Ortak yüzeyler [Generation Composer](../mvp-01-single-image-production/04-generation-composer.md), [Jobs & Candidate Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) ve [Approval](../mvp-01-single-image-production/07-approval.md). Bu dosya onların klip varyantlarını gösterir. Yerel kare düzeni ve oynatma [12](12-clip-editor-and-sprite-sheet.md) kapsamındadır.

## 11.1 · Motion composer

**Artboard’lar**

- [ ] `11.1 · Generate · Knight walk preset · 1440`
- [ ] `11.1 · Generate · Custom motion description · 1440`

### İçerik ve eylemler

Onaylı Knight A-01/R2 ile bağlı referansı, 64 × 64 px hedefi ve palet bağlamını göster. Walk preseti ve serbest hareket tarifi aynı Composer’da iki giriş biçimi. Gönderimden sonra seçili Job/Slot bağlamıyla Review açılır. İlk dilim tek yürüyüş klibini ele alır. Yön girdileri [15.3](15-references-and-character.md#153--direction-views-and-animations) ile eklenir.

### Durumlar

Geçerli onaylı referans, eksik referans veya kullanılamayan AI bağlantısı. İş durumu ve yeniden deneme için 05’in ortak durumları kullanılır. Sheet-first başlangıç yaklaşımıdır. 22.03’ün ürün örnekleriyle doğruladığı strateji ve istisna profili uygulanır.

**İlgili ticket’lar** [22.01](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) · [22.03](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/03-decide-the-frame-generation-strategy.md)

## 11.2 · Clip candidate review

**Artboard’lar**

- [ ] `11.2 · Review · Sheet and extracted key poses · 1440`
- [ ] `11.2 · Review · Clipped cell and identity mismatch · 1440`

### İçerik ve eylemler

Kaynak sheet’i, hücre sınırlarını ve çıkarılan pozları göster. Kaynak poz sayısı ve oynatma hücresi sayısı ayrı okunur. Onaylı neutral tekrar kullanılırsa aynı kaynak kimliği görünür. Keyframe seçimi ve kare incelemesi seçili klip adayını korur. Karakter kimliği ile hareket ayrı değerlendirilir. Döngü karşılaştırması 12.2’nin ortak oynatıcısıyla yürütülür.

### Durumlar

Hücreye sığan sonuç, kesilen/karışan poz, anahtar kare seçili, referans uyumsuz veya elle inceleme bekliyor. Tam, ölçekli, kısmi ve uyumsuz baş çekirdeği sonuçlarının sunumu 22.03 deneyine bağlıdır.

**İlgili ticket’lar** [22.01](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) · [22.02](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/02-set-keyframes-and-regenerate-a-single-frame.md) · [22.03](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/03-decide-the-frame-generation-strategy.md)

## 11.3 · Regenerate one frame

**Artboard’lar**

- [ ] `11.3 · Review · Frame-specific prompt and reference · 1440`
- [ ] `11.3 · Review · Before and replacement pending approval · 1440`

### İçerik ve eylemler

Sorunlu kareyi kimliği, önceki görüntüsü ve kareye özgü tarifle göster. Gönderim ve karşılaştırma tek kareye bağlıdır. Sonuç döndüğünde kullanıcı yeni karenin kimliğini ve pozunu ayrı inceler. Diğer kareler aynı içerik ve sıra içinde kalır.

### Durumlar

Tek kare işi sürüyor, yenileme başarısız veya yenilenen aday inceleme bekliyor. Başarısızlıkta kullanıcı aynı kare bağlamından devam eder. Kabul edilen kare klip düzenlemesi ve onay akışına geri döner.

**İlgili ticket** [22.02](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/02-set-keyframes-and-regenerate-a-single-frame.md)

**Spec** [22](../../../specs/mvp-02-godot-game-assets/22-animation-generation/spec.md) · [23](../../../specs/mvp-02-godot-game-assets/23-clip-editing/spec.md)
