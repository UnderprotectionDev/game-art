# MVP 2 · Godot Game Assets

MVP 1’de onaylanan görselden animasyon, arazi, oyun arayüzü ve şeffaf efekt teslimine uzanan Paper tasarım haritası. Sayfalar kullanıcı işlerine göre gruplanır ve 00–10 sonrasında 11–17 olarak devam eder. Mevcut yüzeylerin format, araç ve durum varyantları aynı çalışma bağlamını kullanır. [MVP 1 haritası](../../README.md) · [Design System](../design-system.md) · [MVP 2 PRD](../../../prd/mvp-02-godot-game-assets.md) · [Spec 22–39](../../../specs/mvp-02-godot-game-assets)

**Durum.** Paper dosyaları ve ortak Design System token’ları hazır. Ekran artboard’ları aşağıdaki sayfalarda çizim checklist’i olarak duruyor. Yerel MVP geliştirmesi için kayıtlı GO geçerli. MVP 2 ürün uygulamasının başlangıç koşulu 21.03’ün olumlu paket kabulü ve sonraki her dilim için önceki teslimin kabulüdür. 21.03’teki güncel geçiş kararı “Geçilemedi”. Paper hazırlığında kurgusal proje verileri kullanılır. [Paper klasörü](https://app.paper.design/files/01MABXD1PRGAFG6TFW0SBPZM5F) · [21.03 geçiş kararı](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md#mvp-2-geçiş-kararı--19-aralık-2026) · [Kullanım izni](../../../references/ai-access-validation.md#kullanım-izni)

## Paper sayfaları

| Sayfa | Yüzey | Grup | Planlanan artboard | Paper |
| --- | --- | ---: | ---: | --- |
| [11 · Animation Generation & Review](11-animation-generation-and-review.md) | Hareket girişi, klip adayı, anahtar kare ve tek kare yenileme | 3 | 6 | [Paper](https://app.paper.design/file/01MABXD69NKTHR28M5NVPEZ6CS/Pa1) |
| [12 · Clip Editor & Sprite Sheet](12-clip-editor-and-sprite-sheet.md) | Timeline, loop, pivot/baseline, onay ve sprite sheet | 4 | 10 | [Paper](https://app.paper.design/file/01MABXD7T9975P82WJQWTJPVR7/Pa1) |
| [13 · Godot Delivery](13-godot-delivery.md) | Hedef proje, SpriteFrames, aynı yola teslim, TileSet, Theme ve manifest | 5 | 15 | [Paper](https://app.paper.design/file/01MABXDA2248HNFX5FMD2HSMZW/Pa1) |
| [14 · Tilesets & Terrain](14-tilesets-and-terrain.md) | Dikiş, bağlantılı atlas, eski atlas ve yerel yenileme | 3 | 7 | [Paper](https://app.paper.design/file/01MABXDCQTXCP50SEZQ0F02D6F/Pa1) |
| [15 · References & Character](15-references-and-character.md) | Referans girdileri, Character Card, yönler ve reskin | 4 | 13 | [Paper](https://app.paper.design/file/01MABXDF45WP1ZH5EPV9B97E6V/Pa1) |
| [16 · UI Kit & Nine-Slice](16-ui-kit-and-nine-slice.md) | Yazısız panel, ayrı durum onayı ve 9-slice | 2 | 6 | [Paper](https://app.paper.design/file/01MABXDH7DPYMYQC3Y50PWMNVV/Pa1) |
| [17 · VFX](17-vfx.md) | Efekt parçaları, klip ve çift zemin alfa incelemesi | 2 | 6 | [Paper](https://app.paper.design/file/01MABXDKBMW2SC4K06QXVGVJNY/Pa1) |

Toplam 23 ekran grubu ve 63 planlanan artboard. `NN.M · Surface · Variant · Width` biçimi MVP 1 ile aynı. 1440 px çizim tabanı kullanılır. Dar pencere uyarlaması mevcut DS.0 ve Editor Shell üzerinden ele alınır. [Paper çalışma düzeni](../../README.md#paper-çalışma-düzeni)

## Teslim dilimleri ve çizim sırası

| Dilim | Kullanıcı yolu | Ürün kabulü |
| --- | --- | --- |
| 1 · Animation | 11 → 12 → 13.1–13.3. Onaylı Knight → Walk → kare yenileme → pivot/süre → görünür karelerden sheet → Godot’ta oynatma ve aynı yola teslim. | [26.02](../../../specs/mvp-02-godot-game-assets/26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md) |
| 2 · Terrain | 14 → 13.4 ve 13.3. Tileset → dikiş → bağlı atlas → Godot arazi fırçası → kaynak değişimi ve aynı TileSet’e yeniden teslim. | [29.02](../../../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md) |
| 3 · Character | 15 → 11/12 → 13.2–13.3. Referans seti → karakter kartı → dört/sekiz yön → yalnız NW yenileme → yön adlı teslim → ayrı Goblin klibi. | [34.02](../../../specs/mvp-02-godot-game-assets/34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md) |
| 4 · UI & VFX | 16 → 13.5 ve 13.3, ardından 17 → 12 ve 13. Yazısız panel, üç durum ve tek durum yeniden teslimi → iki zeminde tek şeffaf efekt sheet’i → paketli çevrimdışı tekrar. | [39.04](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) |

Dilim kabul ticket’ları ilgili yüzeylerde yürütülür. 39.04’te kayıtlı girdilerle çevrimdışı timeline/onion skin, hizalama, sheet, dikiş, eski atlas, 9-slice, çift zemin ve Godot teslimi aynı proje üzerinden gözden geçirilir. Ürün kabul kayıtları gerçek Godot 4 sürümünü, girdileri ve kanıtı içerir.

## Ortak yüzeyler ve açık kararlar

- Composer, Jobs/Review, Approval, Library, görsel inceleme ve hata/kurtarma için MVP 1 desenleri kullanılır. Karakter kartı [00.4 Subject Workspace](../mvp-01-single-image-production/00-shared-shell.md#004--subject-workspace-mvp-2-genişleme-sözleşmesi) üzerinden genişler. AI uygunluğu ve yerel çalışma [00.3](../mvp-01-single-image-production/00-shared-shell.md#003--independent-availability) ile gösterilir.
- Kare stratejisi ve terrain profilleri [22.03](../../../specs/mvp-02-godot-game-assets/22-animation-generation/tickets/03-decide-the-frame-generation-strategy.md) ve [27.03](../../../specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) deneylerinde doğrulanır. Paper; kesilen kare, uyumsuz poz ve dikiş gibi kullanıcıya görünen durumları bu sonuçlara yer bırakacak şekilde çizer.
- Yön ızgarası, timeline kontrolü, takılma uyarısı, seam karşılaştırması ve dilim payı düzenleme etkileşimleri kendi artboard’larında değerlendirilir. Godot sürüm/format desteği [25.01](../../../specs/mvp-02-godot-game-assets/25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) ile başlar ve gerçek import kayıtlarına dayanır. [Ürün kararları](../../../prd/decisions.md) · [Açık kararlar](../../../prd/open-decisions.md) · [Kapsam dışı](../../../prd/out-of-scope.md)
- Rust core klip ve format davranışının sahibidir. Canvas 2D ve yerel editör araçları mevcut editör sınırını izler. Bir alternatif renderer ancak 23’teki ölçüm koşulu oluşursa değerlendirilir. Gerçek playback, dosya yazımı ve offline kabul uygulama testlerine aittir. [Teknoloji yığını](../../../tech-stack.md#editör-durum-ve-görüntü-işleme)

## Ortak çizim verileri

| Nesne | Kurgusal örnek |
| --- | --- |
| Project / Godot root | Ormancı Platformer, `~/Games/Ormanci/art/` ve `~/Games/Ormanci/game/`. Motor teslim yolu örneği `res://art/knight_walk.tres`. |
| Character / Clip | Knight A-01/R2, 64 × 64 px, Ember 16. Walk’ta bir gizli kare ve 160 ms basış / 80 ms komşu. NW örneği üçüncü dilimde reddedilir. Goblin ayrı karakter ve klip. |
| Terrain | Çim–toprak ile taş–kar. Aynı yoldaki çim değişince yalnız çim–toprak eski. |
| UI | Yazısız envanter paneli, dar “Eşyalar” ve geniş “Görev eşyaları”. Büyü düğmesi Ready, Waiting ve Unavailable. |
| VFX | Saklı glow ve halka parçaları. Aynı şeffaf sheet, açık kar ve koyu mağara zeminleri. |

Checklist yalnız çizim ilerlemesini izler. Artboard hazır olduğunda bağlam, görünür işlem uygunluğu, kimlikler, klavye rotası ve ilgili ticket kontrol edilir. Ürün kabul ölçütü, kabul ticket’ında doğrulanmış kanıtla işaretlenir.
