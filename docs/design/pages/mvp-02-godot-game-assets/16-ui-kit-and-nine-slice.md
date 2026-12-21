# 16 · UI Kit & Nine-Slice

[Paper dosyası](https://app.paper.design/file/01MABXDH7DPYMYQC3Y50PWMNVV/Pa1) hazır, ekran artboard’ları planlandı. Kit kompozisyonu ortak [Composer](../mvp-01-single-image-production/04-generation-composer.md), [Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) ve [Approval](../mvp-01-single-image-production/07-approval.md) üzerinde kurulur. Panel aracı yerel editör deseniyle açılır. Theme ve manifest [13.5](13-godot-delivery.md#135--theme--asset-manifest) kapsamındadır.

## 16.1 · Kit composer and state review

**Artboard’lar**

- [ ] `16.1 · Generate · Text-free inventory panel and spell button · 1440`
- [ ] `16.1 · Review · Panel with lettering residue · 1440`
- [ ] `16.1 · Approval · Ready and Waiting approved, Unavailable missing · 1440`

### İçerik ve eylemler

Envanter paneli, çerçeve ve büyü düğmesi için istenen görselleri/rolleri göster. Panel görselinde harf kalıntısını gerçek ölçekte incele. Ready, Waiting ve Unavailable görselleri ayrı ayrı onaylanır. Eksik durum kendi satırında görünür ve üretim yalnız o durum bağlamıyla açılır. Bağlı onaylı dosyaların teslim yolları manifestte görünür.

### Durumlar

Yazısız panel adayı, metin kalıntısı, kısmi onay, tek durum eksik veya üç durum hazır. Genel kit ilerlemesi tek bir görselin onayıyla tamamlanmaz.

**İlgili ticket’lar** [35.01](../../../specs/mvp-02-godot-game-assets/35-ui-kit/tickets/01-generate-a-text-free-ui-kit.md) · [35.02](../../../specs/mvp-02-godot-game-assets/35-ui-kit/tickets/02-approve-each-state-image-separately.md) · [37.01](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/tickets/01-asset-manifest.md)

## 16.2 · Nine-slice panel preview

**Artboard’lar**

- [ ] `16.2 · Nine-Slice · Source PNG and manual guides · 1440`
- [ ] `16.2 · Nine-Slice · Narrow Eşyalar and wide Görev eşyaları · 1440`
- [ ] `16.2 · Nine-Slice · Invalid margins or title overflow · 1440`

### İçerik ve eylemler

Aynı kaynak PNG’de dört dilim payını düzenle, kenar ve merkez yöntemini seç. Dar “Eşyalar” ve geniş “Görev eşyaları” örneğinde dört köşeyi ve metnin sığmasını karşılaştır. Başlık, ayrı önizleme metni olarak kalır. Teslimde aynı sınırlar Godot StyleBoxTexture’a gider.

### Durumlar

Geçerli sınırlar, uyumsuz dilim ölçüsü, metin taşması ve güncel yerel önizleme. Çevrimdışı mevcut PNG’den açılır.

**İlgili ticket’lar** [36.01](../../../specs/mvp-02-godot-game-assets/36-nine-slice/tickets/01-nine-slice-panel-and-title-preview.md) · [38.01](../../../specs/mvp-02-godot-game-assets/38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [35](../../../specs/mvp-02-godot-game-assets/35-ui-kit/spec.md) · [36](../../../specs/mvp-02-godot-game-assets/36-nine-slice/spec.md) · [37](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/spec.md) · [38](../../../specs/mvp-02-godot-game-assets/38-godot-theme/spec.md)
