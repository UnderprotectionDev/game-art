# 14 · Tilesets & Terrain

[Paper dosyası](https://app.paper.design/file/01MABXDCQTXCP50SEZQ0F02D6F/Pa1) hazır, ekran artboard’ları planlandı. Üretim [Composer ve Review](../mvp-01-single-image-production/04-generation-composer.md) bağlamını kullanır. Dikiş ve geçiş hazırlığı seçili kaynakların yerel çalışma yüzeyidir. Godot çıktısı [13.4](13-godot-delivery.md#134--tileset-delivery) kapsamındadır.

## 14.1 · Tile generation & seam preview

**Artboard’lar**

- [ ] `14.1 · Generate · Platformer tileset or seamless texture · 1440`
- [ ] `14.1 · Seam Preview · Individual tile and repeated layout · 1440`
- [ ] `14.1 · Seam Preview · Visible seam and prepared result · 1440`

### İçerik ve eylemler

Platformer tileset’i veya seamless doku için hedef ölçü ve üretim girdileri Composer’da görünür. Sonuçta seçili tile tek başına ve tekrarlı komşuluk içinde incelenir. Kaynak doku ve yerel hazırlanan sonuç karşılaştırılır. Karşı kenar uyumu ile fark edilen tekrar deseni kullanıcıya ayrı gösterilir.

### Durumlar

Aday hazır, dikiş görünür veya yerel sonuç hazırlanmış. Teknik kenar eşitliği ile görsel onay ayrı gösterilir. Tile bölme ve dikiş profili 27.03 doğrulamasına bağlıdır.

**İlgili ticket’lar** [27.01](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/01-generate-tilesets-and-seamless-textures.md) · [27.02](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/02-preview-tile-seams.md) · [27.03](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md)

## 14.2 · Connected transitions

**Artboard’lar**

- [ ] `14.2 · Terrain · Grass to dirt and stone to snow · 1440`
- [ ] `14.2 · Terrain · Compatible edge pairs and empty boundary · 1440`

### İçerik ve eylemler

İki kaynak ve ortak taban tile kimliği, atlas hücreleri ve geçişlerin tekrarlı yerleşimi. Uyumlu yatay/dikey çiftler ve sorunlu kenarlar inceleme noktasına bağlanır. 64 × 64 px çim–toprak profili, 32 tile ve 256 yatay + 256 dikey uyumlu çift örneğidir. Boş zemin ayrı fixture’dır. Kullanıcı atlası yerel olarak hazırlar ve dikişi inceler.

### Durumlar

Kaynaklar seçili, yerel hazırlık, uyuşmayan komşuluk veya incelemeye hazır. 27.03 profil kararı ve 28.01 ürün doğrulaması çizim girdileridir.

**İlgili ticket’lar** [27.03](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) · [28.01](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/tickets/01-build-connected-terrain-transitions.md)

## 14.3 · Changed source & rebuild

**Artboard’lar**

- [ ] `14.3 · Terrain · Grass-dirt stale and stone-snow current · 1440`
- [ ] `14.3 · Terrain · Rebuilt atlas awaiting seam review · 1440`

### İçerik ve eylemler

Aynı kaynak yolundaki çim değişimi yalnız bağlı çim–toprak atlasında eski durumunu gösterir. Taş–kar atlası güncel kalır. Kullanıcı değişen kaynağı görür, yeniden hazırlamayı başlatır ve yeni sonucu dikiş önizlemesinde inceler. Godot’a yeni atlas yazımı için [13.4](13-godot-delivery.md#134--tileset-delivery) kullanılır.

### Durumlar

Kaynak değişmiş, yeniden hazırlama sürüyor, başarısız veya yeni atlas hazır. Yerel atlas, dikiş ve teslim çevrimdışı yolculukta yeniden kullanılır.

**İlgili ticket’lar** [28.02](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/tickets/02-flag-atlases-with-changed-sources.md) · [29.01](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/01-godot-4-tileset-delivery.md) · [29.02](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [27](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/spec.md) · [28](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/spec.md) · [29](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/spec.md)
