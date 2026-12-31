# 13 · Godot Delivery

Ortak: [DS](../design-system.md) · [PNG Export](../mvp-01-single-image-production/09-png-export.md) · [Asset Detail](../mvp-01-single-image-production/08-library-and-asset-detail.md) · [Durumlar](../mvp-01-single-image-production/10-shared-dialogs-and-states.md). PNG Export desenini Godot proje hedefiyle genişletir.

**Yüzey sınırı:** 13.1 Project bağlamında hedef kök seçimidir. 13.2–13.5 onaylı Asset/Revision için aynı teslim yüzeyinin format varyantlarıdır (SpriteFrames, aynı yola yeniden teslim, TileSet, Theme/manifest); her format için ayrı teslim uygulaması çizilmez. Kaynak hazırlığı 12, 14 ve 16’da kalır.

**Paper çizim durumu (27 Aralık 2026):** [13 · Godot Delivery](https://app.paper.design/file/01MABXDA2248HNFX5FMD2HSMZW/Pa1) üzerinde 13.1 için 6, 13.2 için 5, 13.3 için 6, 13.4 ve 13.5 için 4’er ekran çizildi. İşaretli artboard’lar Paper’da vardır. İşaret, ekranın uygulandığını göstermez.

| Ekran | Ne çizilir |
| --- | --- |
| 13.1 · Project target | Godot kökü, teslim klasörü, `res://` yolu |
| 13.2 · SpriteFrames delivery | Klip Revision, kare sırası, süre, pivot |
| 13.3 · Same-path redelivery & receipt | Önceki/yeni teslim, korunan bağlantılar, receipt |
| 13.4 · TileSet delivery | Atlas, terrain komşuluğu, aynı TileSet |
| 13.5 · Theme & asset manifest | 9-slice, durum eşlemesi, manifest yolları |

## 13.1 · Project target

**Artboard’lar**

- [x] `13.1 · Godot Target · Choose project root · 1440`
- [x] `13.1 · Godot Target · Fixed delivery folder · 1440`
- [x] `13.1 · Godot Target · Invalid root or unsupported target · 1440`
- [x] `13.1 · Godot Target · Unsupported version · 1440`
- [x] `13.1 · Godot Target · Folder not writable · 1440`
- [x] `13.1 · Godot Target · Picker cancelled · 1440`

### İçerik ve eylemler

Native klasör seçiciyle Godot proje kökünü bir kez seç. Doğrulanan proje, sabit teslim klasörü ve göreli `res://` yolu görünür kalır. Aday ve geçici dosyalar import kapsamı dışında tutulur. Hedef Godot sürümü/özellik desteği 25.01’in gerçek import ile kaydettiği matrise bağlıdır. Çizimdeki hedef yol örnektir.

### Durumlar

Hedef seçilmemiş, seçici iptal edilmiş, kullanılabilir hedef, geçersiz/yazılamayan kök veya desteklenmeyen hedef. Engel ve toparlanma eylemi aynı yerde okunur.

**Uygulama (26.01).** Paper’daki `res://art/`, `Warden` ve Godot 4.5 örnek veridir. Uygulama sabit `res://gameartcraft/` klasörünü ve diskten okunan sürümü gösterir. Çizilmemiş durumlar aynı düzenle uygulandı: yakında Godot projesi yok, kayıtlı klasör bulunamıyor, seçilen klasör GameArtCraft projesinin kendisi ya da içi, teslim klasörü kullanılamıyor (dosya, bağlantı veya `.gdignore`), denenmemiş Godot 4 sürümü, seçim kaydedilemedi.

**İlgili ticket** [25.01](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md)

## 13.2 · SpriteFrames delivery

**Artboard’lar**

- [x] `13.2 · SpriteFrames · Single walk and atlas · 1440`
- [x] `13.2 · SpriteFrames · Writing and checking · 1440`
- [x] `13.2 · SpriteFrames · Godot check recorded · 1440`
- [x] `13.2 · SpriteFrames · Eight named walks · 1440`
- [x] `13.2 · SpriteFrames · Eight-direction jump with root offset · 1440`

### İçerik ve eylemler

Kaynak klip Revision’ı, PNG/atlas ve SpriteFrames yolları, görünür kare sırası, göreli süre, pivot ve kırpılmış hücre kenar payı bağlamı. İlk dilimde tek `walk`, üçüncü dilimde tek SpriteFrames içinde `walk_n` … `walk_nw`. Kuzeybatı yenilendiğinde plan yalnız `walk_nw` değişikliğini gösterir. VFX’in tek şeffaf sheet’i ve iki zeminde playback [17.2](17-vfx.md#172--dual-background-alpha-review) kapsamında incelenir.

İkinci teslim örneği 64 × 64 px sekiz yönlü zıplamadır. Oynatma sırasındaki beş hücre, üç yeni anahtar poz ve tekrar kullanılan neutral ayrı görünür. Hava karelerinin root offset’i korunur. Sayılar 33.02’deki doğrulama örneğine aittir.

### Durumlar

Hazırlanmış dosyalar, yazım/doğrulama, gerçek import ve playback sonucu varsa kaydı. Motor kabulü gözlenene kadar çıktı hazırlığı ile import sonucu ayrı görünür.

**Uygulama (26.01).** Tek klip ekranları uygulandı. Sekiz yönlü iki artboard ve 13.3’ün tek yön seçimi 30 Aralık 2026’da 33.02 ile uygulandı. Godot klasörü kökü Paper’daki `res://art/` yerine `res://gameartcraft/` olarak kaldı. **Record my check** formu, teslim hazırlanırken görünen ekran ve teslim bilgisinin okunamadığı ekran Paper’da çizili değildir ve aynı bileşenlerle kuruldu. Uygulama gerçek yakınlaştırma yüzdesini gösterir, Paper’daki `1×` örnektir.

**İlgili ticket’lar** [26.01](../../../specs/mvp-02-godot-game-assets/26-godot-clip/tickets/01-godot-4-animation-delivery.md) · [33.02](../../../specs/mvp-02-godot-game-assets/33-multi-direction/tickets/02-deliver-direction-named-clips-in-spriteframes.md)

## 13.3 · Same-path redelivery & receipt

**Artboard’lar**

- [x] `13.3 · Redelivery · New revision and unchanged res path · 1440`
- [x] `13.3 · Redelivery · Selected direction or UI state · 1440`
- [x] `13.3 · Redelivery · Edited outside · Öneri · 1440`
- [x] `13.3 · Redelivery · Stopped by user · 1440`
- [x] `13.3 · Receipt · Written files and previous delivery · 1440`
- [x] `13.3 · Receipt · Failed write or validation · 1440`

### İçerik ve eylemler

Önceki teslim ile seçili onaylı sonucu yan yana göster. Kullanıcı yeniden teslimi açıkça başlatır. Değişen dosyalar ile korunacak bağlantıların kapsamı görünür. Aynı yol, mevcut import ayarları ve sahne bağlantıları korunur. Yazım sonrası receipt Revision’a bağlıdır. Önceki receipt tarihsel kayıttır. Yazım veya doğrulama hatası sonraki eylemi açıklar.

### Durumlar

Onaylı yeni sonuç henüz teslim edilmedi, yazım, iptal, hata, başarılı teslim ve geçmiş receipt. Bu yüzey açık teslim işlemlerini izler.

**Uygulama (26.01).** Klip ekranları uygulandı. `New revision and unchanged res path` tek PNG içindir ve 25.02’nin Library akışında kalır. `Selected direction or UI state` ekranının klip düzeni kullanıldı, yön seçimi 33.02’dedir. `Edited outside` Paper’da öneri olarak işaretlidir ve ürün sahibinin onayını bekler ([açık karar](../../../prd/open-decisions.md)). Çizilmemiş durumlar: ilk teslimin makbuzu, durdurulması ve yarım kalması, eksik dosya, süre dışında değiştirilmiş dosya, önceki teslimde korunmuş Godot süreleri, geri dönüşte yerinde bırakılan yabancı dosya.

**İlgili ticket’lar** [25.02](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) · [33.02](../../../specs/mvp-02-godot-game-assets/33-multi-direction/tickets/02-deliver-direction-named-clips-in-spriteframes.md) · [37.01](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/tickets/01-asset-manifest.md) · [38.01](../../../specs/mvp-02-godot-game-assets/38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md)

## 13.4 · TileSet delivery

**Artboard’lar**

- [x] `13.4 · TileSet · Terrain rules and atlas paths · 1440`
- [x] `13.4 · TileSet · Refreshed atlas at the same target · 1440`
- [x] `13.4 · TileSet · Source changed · 1440`
- [x] `13.4 · TileSet · Validation error · 1440`

### İçerik ve eylemler

Seçili atlas, TileSet ve terrain komşuluk özeti. [Terrain’de](14-tilesets-and-terrain.md) yeni atlas hazırlandıktan sonra aynı TileSet’e açık yeniden teslim yapılır. Atlas kimlikleri ve boyanmış hücrelerin bağlantıları korunur. Gerçek Godot fırçası ve map sonucu 29.02 kanıtına bağlanır.

### Durumlar

Hazır atlas, kaynak değişikliği uyarısı, aynı hedefe yeni atlas veya doğrulama hatası.

**İlgili ticket’lar** [28.02](../../../specs/mvp-02-godot-game-assets/28-terrain-transitions/tickets/02-flag-atlases-with-changed-sources.md) · [29.01](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/01-godot-4-tileset-delivery.md) · [29.02](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

## 13.5 · Theme & asset manifest

**Artboard’lar**

- [x] `13.5 · Theme · StyleBoxTexture and state mapping · 1440`
- [x] `13.5 · Manifest · Three approved states and actual files · 1440`
- [x] `13.5 · Manifest · Waiting updated at the same path · 1440`
- [x] `13.5 · Manifest · Missing states · 1440`

### İçerik ve eylemler

Theme hazırlığında onaylı [9-slice](16-ui-kit-and-nine-slice.md#162--nine-slice-panel-preview) sınırları ve durum eşlemesi. Ready → normal, Unavailable → disabled. Waiting ayrı PNG ve manifest girdisidir. Manifestte onaylı ve teslim edilmiş her durumun gerçek dosya yolu açılabilir. Waiting aynı yola tekrar teslim edildiğinde bir güncel satır kalır. Diğer dosya yolları ve Theme bağlantıları korunur.

### Durumlar

Eksik onay/teslim, doğrulanmış dosya yolları ve tek durum yeniden teslimi. UI kit onay kapsamı [16.1](16-ui-kit-and-nine-slice.md#161--kit-composer-and-state-review) ile paylaşılır.

**Uygulama (37.01).** Üç Manifest ekranı uygulandı. Giriş, kit Library’deki **Go to Godot export** veya **Asset manifest** düğmesidir. Paper’daki `res://art/ui/` yerine kit’in kendi klasörü kullanılır: `res://gameartcraft/<kit>/`. Onaylanmamış durumun Asset numarası yoktur, `not approved yet` yazar. İncelemeyi bekleyen tek bir görsel varsa soluk gösterilir, yoksa ya da birden çoksa kutu boş kalır. İlk sekme **States** olur ve düğme durumlarını gösterir. Panel veya çerçeve bir işlem beklerken ya da kit’te durum yokken sekme **Pictures** olur ve bütün parçalar listelenir. Birden çok görsel beklerken satırdaki **Deliver only this** yalnız onu yazar. 16.1’deki `Not tried in Godot yet.` satırı `Check it in Godot. We cannot see it there.` oldu, çünkü uygulama oyundaki denemeyi göremez. Çizilmemiş durumlar aynı düzenle uygulandı: ilk teslim, onaylı yeni sürüm, dışarıda düzenlenmiş veya silinmiş dosya, manifest dosyasının metni, yazma, yarım kalma ve geri alma.

**Uygulama (38.01).** Theme ekranı uygulandı ve hiç teslim edilmemiş kit’in ilk ekranı oldu. Dosya listesi Paper’daki özet satırıyla açılır, kaydırınca bütün dosyalar görünür. Sığmayan yol kit klasörünün adından başlar, tam yol sağdaki kutudadır. Theme adı kit klasörünün adıdır: `<kit>.tres`. Hover ve Pressed de Ready’yi gösterir. Godot projesinin varsayılan doku filtresi Nearest değilse **In your scene** kutusuna bu ayarı anlatan bir cümle eklenir. **Waiting updated** ekranından listeye üstteki yolda kit adıyla dönülür. Manifest listesinde bir yol sığmazsa bütün yollar `res://…/<kit>/` ile kısalır, klasörün tamamı sağdaki kutudadır. Asset manifest’teki her teslim eylemi önce 13.3’ün düzeniyle bu teslimin neyi yazacağını gösterir, yazmayı o ekranın ana düğmesi başlatır. **Used by** doğrulanmış Theme’deki yeri gösterir (`Theme · Button normal`). Theme bulunamadığında veya düzenlendiğinde sütun bunu bildirir. Çizilmemiş durumlar aynı düzenle uygulandı: kenar payı kaydedilmemiş parça, önceki sürümün payını kullanan parça, yalnız yeni kenar payları, dışarıda düzenlenmiş veya silinmiş Theme, yalnız düğme ya da çerçeve içeren kit.

**İlgili ticket’lar** [37.01](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/tickets/01-asset-manifest.md) · [38.01](../../../specs/mvp-02-godot-game-assets/38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md) · [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Spec** [25](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/spec.md) · [26](../../../specs/mvp-02-godot-game-assets/26-godot-clip/spec.md) · [29](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/spec.md) · [33](../../../specs/mvp-02-godot-game-assets/33-multi-direction/spec.md) · [37](../../../specs/mvp-02-godot-game-assets/37-asset-manifest/spec.md) · [38](../../../specs/mvp-02-godot-game-assets/38-godot-theme/spec.md)
