# MVP 2 — Godot için oyun görselleri

## Amaç

MVP 1’de onaylanan görsellerden aynı Godot 4 projesinde oynatılabilen animasyon, boyanabilen arazi, kullanılabilen arayüz ve şeffaf efekt teslim etmek.

Yerel geliştirme kararı (26 Aralık 2026). Spec 22 ve 25 paralel başlayabilir. [MVP 1 kabul kaydı (21.03)](../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) açık kalır. 06.03, 13.02 ve 14.02’deki mevcut işlevler kullanılabilir. Bu ticket’ların kalan doğrulamaları MVP 2 geliştirmesini engellemez. Her teslim dilimi kendi kabul ölçütlerini karşılamalıdır. Dağıtım kapalıdır.

## Kapsam

Spec 22–39 bu MVP’nin kapsamıdır. [MVP 2 spec ve ticket klasörü](../specs/mvp-02-godot-game-assets).

Yerel işleme, görsel üretimine ek olarak yerel işleme altyapısı gerektiren kapsamı gösterir. 64×64 pixel art önceliklidir. [Teknik deneyler](../references/ai-access-validation.md#kalıcı-teknik-sonuçlar) yöntemleri örneklerle sınadı. Ürün kabulü bu aşamada yürütülür.

| Özellik | Kimlik | Not |
| --- | --- | --- |
| UI kit | GEN-007 |  |
| VFX | GEN-008 |  |
| Tileset ve seamless doku | GEN-010 | Yerel işleme |
| Tekrar kullanılabilir VFX parçaları | GEN-019 |  |
| Bağlantılı arazi geçişleri | EDIT-021 | Yerel işleme |
| Görünüm ve yön | GEN-013 |  |
| Hareket presetleri | ANI-001 |  |
| Serbest animasyon promptu | ANI-002 |  |
| Anahtar kare ve kare promptu | ANI-005 |  |
| Çok yönlü animasyon | ANI-007 |  |
| Kare seçimi ve sıralama | ANI-008 |  |
| Timeline ve onion skin | ANI-009 |  |
| Oynatma ve döngü | ANI-010 |  |
| Kare hizalama ve pivot | ANI-011 |  |
| Sprite sheet | ANI-012 |  |
| Animasyon reskin (mevcut görsel kareler ve hareket tarifiyle yeniden üretim) | ANI-019 |  |
| Yazısız 9-slice panel ve örnek metinle önizleme | EDIT-012 |  |
| Tile önizleme | EDIT-013 |  |
| Kaynağı değişmiş geçiş atlaslarını gösterme | EDIT-020 |  |
| İki proje zemini üzerinde yarı saydam efekt ve renk saçağı kontrolü | EDIT-026 |  |
| Stil ve içerik referans setleri | CTX-003 |  |
| Karakter kartı | CTX-011 |  |
| Godot 4 teslimi | EXP-005 | SpriteFrames, TileSet ve Theme. Parallax2D teslimi MVP 3 kapsamındadır. |
| Asset manifesti | EXP-006 |  |

## Senaryo

1. Onaylı şövalyenin yürüyüşünü üret. Bir kareyi yenile, pivotu ve basış süresini ayarla, onaylı görünür karelerden sprite sheet al ve Godot 4’te yürüyüşü oynat. Aynı yola yeniden teslimde sahne bağlantısı, süre ve ayak hizası korunur.
2. Platformer tileset’ini hazırla, dikişleri önizle ve Godot arazi fırçasıyla boya. Kaynak tile değişince yalnız ilgili atlası yeniden hazırla. Aynı TileSet güncellenir ve boyanmış harita korunur.
3. Karakter kartından dört ve sekiz yönü karşılaştır. Yalnız reddedilen yönü yenile ve diğer yönlerin Godot teslimini koru. Şövalyenin kareleri ve hareket tarifiyle aynı stildeki gobline ayrı bir yürüyüş hazırla.
4. 9-slice paneli iki genişlikte dene ve üç düğme durumunu ayrı onayla. Bir durumu aynı yola yeniden teslim et. Aynı şeffaf VFX sheet’ini iki zeminde oynat ve renk saçağı ile kademeli alfayı incele.
5. Paketlenmiş uygulamada ağ ve Codex oturumu kapalıyken kayıtlı girdilerle yerel timeline, onion skin, hizalama, sprite sheet, tile ve atlas, 9-slice, VFX önizlemesi ile Godot teslimini yeniden doğrula. AI gönderim sayısı sıfırdır.

## Kabul

Aynı örnek projede şu kontroller sırayla tamamlanır. Son kayıt paketli MVP 2 kabulüdür.

- [Yürüyüş ve Godot klibi](../specs/mvp-02-godot-game-assets/26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)
- [Tileset ve arazi](../specs/mvp-02-godot-game-assets/29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)
- [Karakter ve yön tutarlılığı](../specs/mvp-02-godot-game-assets/34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)
- [UI ve VFX](../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

## Sonraki aşama

[MVP 3 — Görsel üretim ve düzenleme](mvp-03-art-production-and-editing.md)
