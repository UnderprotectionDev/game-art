# 20 · Motion Tools

Ortak: [DS](../design-system.md) · [Clip Editor](../mvp-02-godot-game-assets/12-clip-editor-and-sprite-sheet.md) · [Oynatıcı](../mvp-02-godot-game-assets/12-clip-editor-and-sprite-sheet.md#122--playback--loop-comparison) · [Godot Delivery](../mvp-02-godot-game-assets/13-godot-delivery.md). Ekipman, UI ve çoklu klip hareketleri ile videodan sprite sheet üretimi.

**Yüzey sınırı:** 20.1 ve 20.2, 12 Clip Editor & Sprite Sheet’in oynatma, kare ve paket önizlemesini kullanır; 20.3 video içe aktarma yüzeyidir. Godot varyantı mevcut 13 teslim yüzeyinde açılır. Pelerinin durağan hizası 18.2’ye aittir.

**Paper çizim durumu (21 Aralık 2026):** [20 · Motion Tools](https://app.paper.design/file/01MABXWC6D5TW1ZSKYR15RK3MT/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 20.1 · Equipment and UI playback | Gövde + pelerin sheet’i, altın ikon parlaması |
| 20.2 · Cross-clip alignment and motion packs | Klip ölçeği ve ayak hizası, adlı klip paketi |
| 20.3 · Video to sprite sheet | Video bilgisi, kare seçimi, sıralı sheet |

## 20.1 · Equipment and UI playback

**Artboard’lar**

- [ ] `20.1 · Playback · Walk with separate animated cape sheet · 1440`
- [ ] `20.1 · Playback · Gold icon shine and timing · 1440`

### İçerik ve eylemler

Gövde ve pelerin sheet’ini ortak hücre sırasıyla oynat ve pelerini ayrı kapat/aç. Öndeki kol ve omuz her karede incelenir. Altın ikonunun parlaması süreyle oynatılır ve bağımsız hareketli Asset olarak değerlendirilebilir.

### Durumlar

Gövde ve pelerin eşleşiyor, örtüşme sorunu veya ikon klibi incelemede.

**İlgili ticket’lar** [41.02](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/tickets/02-create-an-animated-equipment-sheet.md) · [46.01](../../../specs/mvp-03-art-production-and-editing/46-ui-animation/tickets/01-ui-animation.md)

## 20.2 · Cross-clip alignment and motion packs

**Artboard’lar**

- [ ] `20.2 · Motion Pack · Walk and attack at mismatched scales · 1440`
- [ ] `20.2 · Motion Pack · Aligned feet and intentional crouch · 1440`
- [ ] `20.2 · Motion Pack · Named clips in common cells and Godot delivery · 1440`

### İçerik ve eylemler

Yürüyüş ve saldırıyı art arda karşılaştır. Gövde ölçeği ve yere basan ayak konumu ayarlanırken kasıtlı eğilme/zıplama ve piksel ayrıntısı korunur. Ortak hücreli pakette hareket adları ve süreler ayrı kalır. Godot oynatma aynı geçişi sınar.

### Durumlar

Ölçek farkı, hizalanmış klipler, paket ve teslim sonucu.

**İlgili ticket’lar** [47.01](../../../specs/mvp-03-art-production-and-editing/47-cross-clip-scale-pack/tickets/01-align-character-scale-and-feet-across-clips.md) · [47.02](../../../specs/mvp-03-art-production-and-editing/47-cross-clip-scale-pack/tickets/02-build-a-motion-pack.md)

## 20.3 · Video to sprite sheet

**Artboard’lar**

- [ ] `20.3 · Video Import · Source video and decoded frame selection · 1440`
- [ ] `20.3 · Video Import · Ordered sheet and unsupported input · 1440`

### İçerik ve eylemler

Kullanıcı videosu için okunan süre ve kare bilgisi, çözülen karelerden seçili sıra ve ortaya çıkan sheet gösterilir. FFmpeg/ffprobe yalnız yönetilen medya adımlarının teknik kaydıdır.

### Durumlar

Video okunuyor, çıktı incelenebilir veya codec desteklenmiyor.

**İlgili ticket** [48.01](../../../specs/mvp-03-art-production-and-editing/48-video-to-sheet/tickets/01-video-to-sprite-sheet-conversion.md)

**Spec** [41](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/spec.md) · [46](../../../specs/mvp-03-art-production-and-editing/46-ui-animation/spec.md) · [47](../../../specs/mvp-03-art-production-and-editing/47-cross-clip-scale-pack/spec.md) · [48](../../../specs/mvp-03-art-production-and-editing/48-video-to-sheet/spec.md)
