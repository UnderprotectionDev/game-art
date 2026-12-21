# 37 · Export Formats

Ortak: [DS](../design-system.md) · [PNG Export](../mvp-01-single-image-production/09-png-export.md) · [Godot Delivery](../mvp-02-godot-game-assets/13-godot-delivery.md) · [Quality Control](../mvp-03-art-production-and-editing/26-quality-control.md) · [Batch Export](38-batch-export-and-naming.md). Onaylı klipten animasyon medyası, atlas/JSON, PNG dizisi ve Aseprite teslimi.

**Yüzey sınırı:** Bu sayfa formatların önizleme ve doğrulamasını çizer; ortak teslim, önizleme ve receipt davranışı 09, 13 ve 26’dan gelir. Teslim planı ve sonuç listesi [38](38-batch-export-and-naming.md)’de toplanır. Aseprite yazıcı seçimi ve gerçek açma koşulu 91.02’ye bağlıdır.

**Paper çizim durumu (21 Aralık 2026):** [37 · Export Formats](https://app.paper.design/file/01MABXX828K0SPEBWBQBM6PGJK/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 37.1 · Animation media | GIF, WebP, video; kare sırası, süre, döngü |
| 37.2 · Atlas, JSON and frame sequence | Atlas hücresi, JSON kaydı, PNG dizisi |
| 37.3 · Aseprite delivery | Walk/attack etiketleri, kare süreleri, doğrulama |

## 37.1 · Animation media

**Artboard’lar**

- [ ] `37.1 · Media Export · GIF and WebP preview with visible frame order · 1440`
- [ ] `37.1 · Media Export · Video receipt with duration and loop playback · 1440`

### İçerik ve eylemler

Onaylı klipten GIF, WebP ve video hazırlanır. Görünür kareler, basış karesinin iki kat süresi, toplam süre ve son–ilk geçişi çıktı üzerinde incelenir. Video döngüsü tekrar açık oynatıcıda karşılaştırılır.

### Durumlar

Hazırlanıyor, doğrulanan dosya veya codec/yazım sorunu. Alfa yetenekleri format ve codec seçimine göre çizimde değerlendirilir; şeffaflık isteyen VFX için seçimin sonucu görünür.

**İlgili ticket** [88.01](../../../specs/mvp-05-automation-and-delivery/88-animation-media-export/tickets/01-animation-media-export.md)

## 37.2 · Atlas, JSON and frame sequence

**Artboard’lar**

- [ ] `37.2 · Raster Export · Atlas cell selected with JSON metadata · 1440`
- [ ] `37.2 · Raster Export · Ordered transparent PNG sequence · 1440`

### İçerik ve eylemler

Atlas bölgesi ve JSON kaydı aynı onaylı kareyi, pivotu, hareketi ve süreyi gösterir. PNG dizisinde her görünür kare süresinden bağımsız bir kez yer alır; sıra, hizalama ve alfa korunur. Süre bilgisi atlas/JSON’da incelenir.

### Durumlar

Geçerli paket, eksik atlas kaydı veya PNG doğrulama sorunu.

**İlgili ticket’lar** [89.01](../../../specs/mvp-05-automation-and-delivery/89-atlas-json/tickets/01-sprite-atlas-and-json-export.md) · [90.01](../../../specs/mvp-05-automation-and-delivery/90-frame-sequence/tickets/01-png-frame-sequence-export.md)

## 37.3 · Aseprite delivery

**Artboard’lar**

- [ ] `37.3 · Aseprite Export · Walk and attack tags with frame timing · 1440`
- [ ] `37.3 · Aseprite Export · Editable output and writer validation · 1440`

### İçerik ve eylemler

Tek düzenlenebilir dosyada walk/attack etiketleri, kare aralıkları ve süreler görünür. Gerçek Aseprite’ta saldırı karesi düzenlenip kaydedilir. Yazıcı seçimi ve gerçek açma koşulu 91.02’ye bağlıdır.

### Durumlar

Hazırlanan dosya, gerçek açma sonucu veya doğrulama hatası.

**İlgili ticket’lar** [91.01](../../../specs/mvp-05-automation-and-delivery/91-aseprite-export/tickets/01-aseprite-delivery.md) · [91.02](../../../specs/mvp-05-automation-and-delivery/91-aseprite-export/tickets/02-decide-the-aseprite-writer.md)

**Spec** [88](../../../specs/mvp-05-automation-and-delivery/88-animation-media-export/spec.md) · [89](../../../specs/mvp-05-automation-and-delivery/89-atlas-json/spec.md) · [90](../../../specs/mvp-05-automation-and-delivery/90-frame-sequence/spec.md) · [91](../../../specs/mvp-05-automation-and-delivery/91-aseprite-export/spec.md)
