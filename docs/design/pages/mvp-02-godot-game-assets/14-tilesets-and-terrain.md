# 14 · Tilesets & Terrain

Ortak: [DS](../design-system.md) · [Jobs](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [TileSet teslimi](13-godot-delivery.md#134--tileset-delivery). Tile üretimi, dikiş incelemesi ve bağlı geçiş atlası.

**Yüzey sınırı:** 14.1 kendi Tilesets sekmesindedir; üretim formu, aday incelemesi ve onay burada yapılır. Generate formunda ve tek görsel incelemesinde tileset görünmez. Jobs, tileset işini sayar ve listeler; açılınca Tilesets sekmesinde ilgili tileset ve aday seçilir. 14.2 ve 14.3 seçili kaynakların aynı yerel dikiş/geçiş çalışma yüzeyidir; 14.3 bu yüzeyin kaynak değişimi durumudur. Godot çıktısı 13.4’e aittir.

**Paper çizim durumu (21 Aralık 2026):** [14 · Tilesets & Terrain](https://app.paper.design/file/01MABXDCQTXCP50SEZQ0F02D6F/Pa1) hazır. 14.1’in 12 ekranı Tilesets sekmesinde çizildi; listesi verify becerisinin [parity.ts](../../../../.claude/skills/verify-gameartcraft/audits/tilesets-parity/parity.ts) dosyasındadır. 14.2’nin yedi, 14.3’ün dört ekranı da aynı listededir ve uygulamadadır (spec 28).

| Ekran | Ne çizilir |
| --- | --- |
| 14.1 · Tile generation & seam preview | Hedef ölçü, tekrarlı komşuluk, dikiş |
| 14.2 · Connected transitions | İki kaynak, atlas hücreleri, uyumlu kenarlar |
| 14.3 · Changed source & rebuild | Eski atlas, yeniden hazırlama, yeni sonuç |

## 14.1 · Tile generation & seam preview

**Artboard’lar**

Hepsi Tilesets sekmesindedir, 1440 × 900.

- Yeni tileset: platform formu, 23 tile görünümü, ince parçalı form, kesintisiz doku formu
- Üretim sürerken: adayların ilerlemesi
- Platform incelemesi: set denetimi, ek tile’lar, eksik tile, doldurulmuş eksik tile
- Onaylı set
- Doku incelemesi: 3 × 3 dikiş ve Fill

### İçerik ve eylemler

Platformer tileset’i veya seamless doku için tile ölçüsü ve üretim girdileri Tilesets sekmesindeki formda görünür. Gönderilmemiş taslak sekme değişince korunur. Sonuçta seçili tile tek başına ve tekrarlı komşuluk içinde incelenir. Kaynak doku ve yerel hazırlanan sonuç karşılaştırılır. Karşı kenar uyumu ile fark edilen tekrar deseni kullanıcıya ayrı gösterilir.

Eksik tile, kaynağı varsa bu bilgisayarda doldurulur; yoksa aday yeniden üretilir. Kesilemeyen bir görsel de yalnız yeniden üretilebilir. İlk onay ad sorar ve seti tek Asset olarak kaydeder. Ek tile’lar eksiksiz bir adaya onaydan önce de eklenebilir. Onaylı sete ince parçalar ve ek tile’lar eklenince sonuç yeni Revision olarak ayrıca onaylanır.

Birleşimi bozan delik, yapılan değişiklik geri alınarak veya aday yeniden üretilerek düzelir; Editör yalnız sildiği için onarım yolu olarak sunulmaz. Örnek zeminlerin ikisinde de bulunmayan bozuk birleşim, çevresinden türetilen küçük bir zeminde gösterilir. Bu görünüm Paper’da yoktur, mevcut zemin seçicisini ve hata işaretini kullanır. Onaylı tileset AI edit almaz.

### Durumlar

Aday hazır, dikiş görünür veya yerel sonuç hazırlanmış. Teknik kenar eşitliği ile görsel onay ayrı gösterilir. Tile bölme ve dikiş profili 27.03 doğrulamasına bağlıdır.

**İlgili ticket’lar** [27.01](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/01-generate-tilesets-and-seamless-textures.md) · [27.02](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/02-preview-tile-seams.md) · [27.03](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md)

## 14.2 · Connected transitions

**Artboard’lar**

Hepsi 1440 × 900.

- Yeni arazi: iki doku, birbirine uymayan dokular
- Atlas hazırlanırken
- Arazi incelemesi: tek bozuk kenar, bütün birleşimler, düzeltilmiş kenar, onaya hazır atlas

### İçerik ve eylemler

İki kaynak ve ortak taban tile kimliği, atlas hücreleri ve geçişlerin tekrarlı yerleşimi. Uyumlu yatay/dikey çiftler ve sorunlu kenarlar inceleme noktasına bağlanır. 64 × 64 px çim–toprak profili, 32 tile ve 256 yatay + 256 dikey uyumlu çift örneğidir. Kullanıcı atlası yerel olarak hazırlar ve dikişi örnek zeminde veya birleşim listesinde inceler. Seçili tile, zemin ve yakınlaştırma arazi açık kaldıkça korunur. Boş zemin sınırı ekranda yoktur, Godot denetiminde ayrı sınanır.

Son tile’dan sonraki kayıt sırasında **Stop** ve **Tilesets** düğmesi kapanır, ipucu nedenini söyler. Bu durum Paper’da yoktur.

### Durumlar

Kaynaklar seçili, yerel hazırlık, uyuşmayan komşuluk veya incelemeye hazır. 27.03 profil kararı ve 28.01 ürün doğrulaması çizim girdileridir.

**İlgili ticket’lar** [27.03](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) · [28.01](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/tickets/01-build-connected-terrain-transitions.md)

## 14.3 · Changed source & rebuild

**Artboard’lar**

Hepsi 1440 × 900.

- Kaynağı değişmiş atlas
- Yeniden hazırlanırken ve durduğunda
- Yeni atlas, onaylı atlasın yanında

### İçerik ve eylemler

Aynı kaynak yolundaki çim değişimi yalnız bağlı çim–toprak atlasında eski durumunu gösterir. Taş–kar atlası güncel kalır. Kullanıcı değişen kaynağı görür, yeniden hazırlamayı başlatır ve yeni sonucu dikiş önizlemesinde inceler. Godot’a yeni atlas yazımı için [13.4](13-godot-delivery.md#134--tileset-delivery) kullanılır.

### Durumlar

Kaynak değişmiş, yeniden hazırlama sürüyor, başarısız veya yeni atlas hazır. Yerel atlas, dikiş ve teslim çevrimdışı yolculukta yeniden kullanılır.

**İlgili ticket’lar** [28.02](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/tickets/02-flag-atlases-with-changed-sources.md) · [29.01](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/01-godot-4-tileset-delivery.md) · [29.02](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [27](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/spec.md) · [28](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/spec.md) · [29](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/spec.md)
