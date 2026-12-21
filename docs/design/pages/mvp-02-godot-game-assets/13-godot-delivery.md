# 13 · Godot Delivery

Ortak: [DS](../design-system.md) · [PNG Export](../mvp-01-single-image-production/09-png-export.md) · [Asset Detail](../mvp-01-single-image-production/08-library-and-asset-detail.md) · [Durumlar](../mvp-01-single-image-production/10-shared-dialogs-and-states.md). PNG Export desenini Godot proje hedefiyle genişletir.

**Yüzey sınırı:** 13.1 Project bağlamında hedef kök seçimidir. 13.2–13.5 onaylı Asset/Revision için aynı teslim yüzeyinin format varyantlarıdır (SpriteFrames, aynı yola yeniden teslim, TileSet, Theme/manifest); her format için ayrı teslim uygulaması çizilmez. Kaynak hazırlığı 12, 14 ve 16’da kalır.

**Paper çizim durumu (21 Aralık 2026):** [13 · Godot Delivery](https://app.paper.design/file/01MABXDA2248HNFX5FMD2HSMZW/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 13.1 · Project target | Godot kökü, teslim klasörü, `res://` yolu |
| 13.2 · SpriteFrames delivery | Klip Revision, kare sırası, süre, pivot |
| 13.3 · Same-path redelivery & receipt | Önceki/yeni teslim, korunan bağlantılar, receipt |
| 13.4 · TileSet delivery | Atlas, terrain komşuluğu, aynı TileSet |
| 13.5 · Theme & asset manifest | 9-slice, durum eşlemesi, manifest yolları |

## 13.1 · Project target

**Artboard’lar**

- [ ] `13.1 · Godot Target · Choose project root · 1440`
- [ ] `13.1 · Godot Target · Fixed delivery folder · 1440`
- [ ] `13.1 · Godot Target · Invalid root or unsupported target · 1440`

### İçerik ve eylemler

Native klasör seçiciyle Godot proje kökünü bir kez seç. Doğrulanan proje, sabit teslim klasörü ve göreli `res://` yolu görünür kalır. Aday ve geçici dosyalar import kapsamı dışında tutulur. Hedef Godot sürümü/özellik desteği 25.01’in gerçek import ile kaydettiği matrise bağlıdır. Çizimdeki hedef yol örnektir.

### Durumlar

Hedef seçilmemiş, seçici iptal edilmiş, kullanılabilir hedef, geçersiz/yazılamayan kök veya desteklenmeyen hedef. Engel ve toparlanma eylemi aynı yerde okunur.

**İlgili ticket** [25.01](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md)

## 13.2 · SpriteFrames delivery

**Artboard’lar**

- [ ] `13.2 · SpriteFrames · Single walk and atlas · 1440`
- [ ] `13.2 · SpriteFrames · Eight named walks · 1440`
- [ ] `13.2 · SpriteFrames · Eight-direction jump with root offset · 1440`

### İçerik ve eylemler

Kaynak klip Revision’ı, PNG/atlas ve SpriteFrames yolları, görünür kare sırası, göreli süre, pivot ve kırpılmış hücre kenar payı bağlamı. İlk dilimde tek `walk`, üçüncü dilimde tek SpriteFrames içinde `walk_n` … `walk_nw`. Kuzeybatı yenilendiğinde plan yalnız `walk_nw` değişikliğini gösterir. VFX’in tek şeffaf sheet’i ve iki zeminde playback [17.2](17-vfx.md#172--dual-background-alpha-review) kapsamında incelenir.

İkinci teslim örneği 64 × 64 px sekiz yönlü zıplamadır. Oynatma sırasındaki beş hücre, üç yeni anahtar poz ve tekrar kullanılan neutral ayrı görünür. Hava karelerinin root offset’i korunur. Sayılar 33.02’deki doğrulama örneğine aittir.

### Durumlar

Hazırlanmış dosyalar, yazım/doğrulama, gerçek import ve playback sonucu varsa kaydı. Motor kabulü gözlenene kadar çıktı hazırlığı ile import sonucu ayrı görünür.

**İlgili ticket’lar** [26.01](../../../specs/mvp-02-godot-game-assets/26-godot-clip/tickets/01-godot-4-animation-delivery.md) · [33.02](../../../specs/mvp-02-godot-game-assets/33-multi-direction/tickets/02-deliver-direction-named-clips-in-spriteframes.md)

## 13.3 · Same-path redelivery & receipt

**Artboard’lar**

- [ ] `13.3 · Redelivery · New revision and unchanged res path · 1440`
- [ ] `13.3 · Redelivery · Selected direction or UI state · 1440`
- [ ] `13.3 · Receipt · Written files and previous delivery · 1440`
- [ ] `13.3 · Receipt · Failed write or validation · 1440`

### İçerik ve eylemler

Önceki teslim ile seçili onaylı sonucu yan yana göster. Kullanıcı yeniden teslimi açıkça başlatır. Değişen dosyalar ile korunacak bağlantıların kapsamı görünür. Aynı yol, mevcut import ayarları ve sahne bağlantıları korunur. Yazım sonrası receipt Revision’a bağlıdır. Önceki receipt tarihsel kayıttır. Yazım veya doğrulama hatası sonraki eylemi açıklar.

### Durumlar

Onaylı yeni sonuç henüz teslim edilmedi, yazım, iptal, hata, başarılı teslim ve geçmiş receipt. Bu yüzey açık teslim işlemlerini izler.

**İlgili ticket’lar** [25.02](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) · [33.02](../../../specs/mvp-02-godot-game-assets/33-multi-direction/tickets/02-deliver-direction-named-clips-in-spriteframes.md) · [37.01](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/tickets/01-asset-manifest.md) · [38.01](../../../specs/mvp-02-godot-game-assets/38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md)

## 13.4 · TileSet delivery

**Artboard’lar**

- [ ] `13.4 · TileSet · Terrain rules and atlas paths · 1440`
- [ ] `13.4 · TileSet · Refreshed atlas at the same target · 1440`

### İçerik ve eylemler

Seçili atlas, TileSet ve terrain komşuluk özeti. [Terrain’de](14-tilesets-and-terrain.md) yeni atlas hazırlandıktan sonra aynı TileSet’e açık yeniden teslim yapılır. Atlas kimlikleri ve boyanmış hücrelerin bağlantıları korunur. Gerçek Godot fırçası ve map sonucu 29.02 kanıtına bağlanır.

### Durumlar

Hazır atlas, kaynak değişikliği uyarısı, aynı hedefe yeni atlas veya doğrulama hatası.

**İlgili ticket’lar** [28.02](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/tickets/02-flag-atlases-with-changed-sources.md) · [29.01](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/01-godot-4-tileset-delivery.md) · [29.02](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

## 13.5 · Theme & asset manifest

**Artboard’lar**

- [ ] `13.5 · Theme · StyleBoxTexture and state mapping · 1440`
- [ ] `13.5 · Manifest · Three approved states and actual files · 1440`
- [ ] `13.5 · Manifest · Waiting updated at the same path · 1440`

### İçerik ve eylemler

Theme hazırlığında onaylı [9-slice](16-ui-kit-and-nine-slice.md#162--nine-slice-panel-preview) sınırları ve durum eşlemesi. Ready → normal, Unavailable → disabled. Waiting ayrı PNG ve manifest girdisidir. Manifestte onaylı ve teslim edilmiş her durumun gerçek dosya yolu açılabilir. Waiting aynı yola tekrar teslim edildiğinde bir güncel satır kalır. Diğer dosya yolları ve Theme bağlantıları korunur.

### Durumlar

Eksik onay/teslim, doğrulanmış dosya yolları ve tek durum yeniden teslimi. UI kit onay kapsamı [16.1](16-ui-kit-and-nine-slice.md#161--kit-composer-and-state-review) ile paylaşılır.

**İlgili ticket’lar** [37.01](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/tickets/01-asset-manifest.md) · [38.01](../../../specs/mvp-02-godot-game-assets/38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [25](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/spec.md) · [26](../../../specs/mvp-02-godot-game-assets/26-godot-clip/spec.md) · [29](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/spec.md) · [33](../../../specs/mvp-02-godot-game-assets/33-multi-direction/spec.md) · [37](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/spec.md) · [38](../../../specs/mvp-02-godot-game-assets/38-godot-theme/spec.md)
