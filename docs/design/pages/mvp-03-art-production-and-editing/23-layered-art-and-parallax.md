# 23 · Layered Art & Parallax

Ortak: [DS](../design-system.md) · [Editör kabuğu](../mvp-01-single-image-production/00-shared-shell.md) · [Godot Delivery](../mvp-02-godot-game-assets/13-godot-delivery.md). Görseli katmanlara ayırır, parallax’ta önizler ve katmanlı formatlarda teslim eder.

**Yüzey sınırı:** Katman ayırma (23.1), parallax önizlemesi (23.2) ve format teslimi (23.3) aynı onaylı katman ilişkilerini kullanır. Editör kabuğu ve 13 Godot Delivery ortak desenlerdir. Orman arka planı 21.1’den gelir.

**Paper çizim durumu (21 Aralık 2026):** [23 · Layered Art & Parallax](https://app.paper.design/file/01MABXWGV866FDBTHB4N7FQ0TE/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 23.1 · Layer separation | Ağaç/dağ/gökyüzü rolleri, maske düzeltme, birleşim |
| 23.2 · Parallax preview and replacement | Kamera konumu, açılan boşluk, dağ değişimi |
| 23.3 · Layered delivery | Parallax2D sahnesi, adlı katmanlı PSD |

## 23.1 · Layer separation

**Artboard’lar**

- [ ] `23.1 · Layer Review · Source and tree mountain sky labels · 1440`
- [ ] `23.1 · Layer Review · Ambiguous boundary and manual correction · 1440`
- [ ] `23.1 · Layer Review · Reassembly and occluded gap · 1440`

### İçerik ve eylemler

Kaynağı ve ağaç, dağ, gökyüzü rollerini yan yana incele. Kullanıcı belirsiz sınırı işaret ya da maske ile düzeltir. Korunan görünür RGBA tek katmana atanır ve özgün koordinatlarda birleşir. Atılan düşük alfa ayrı raporlanır; örtülü boşluk için doldurulmuş yeni aday ayrıca onaylanır.

### Durumlar

Belirsiz sınır, değişen maske, karşılaştırılmış birleşim ve örtülü boşluk. 54.02 yerel yöntemi seçerse ayırma çevrimdışı çalışır. AI yöntemi seçilirse ayırma, bağlantı gerektiren bir Generation Job olarak ortak Jobs durumlarını kullanır. Kayıtlı katmanlarla inceleme ve parallax önizlemesi yerel kalır.

**İlgili ticket’lar** [54.01](../../../specs/mvp-03-art-production-and-editing/54-layer-separation/tickets/01-layer-separation.md) · [54.02](../../../specs/mvp-03-art-production-and-editing/54-layer-separation/tickets/02-evaluate-layer-separation-methods.md)

## 23.2 · Parallax preview and replacement

**Artboard’lar**

- [ ] `23.2 · Parallax · Exposed mountain gap at saved camera position · 1440`
- [ ] `23.2 · Parallax · Replayed camera motion after mountain replacement · 1440`

### İçerik ve eylemler

Kamera konumu, katman sırası ve hızlarını göster. Kusurun açıldığı konumda dağ katmanı için yeni onaylı Revision seçilir. Kamera hareketi aynı ayarlarla tekrar oynatılır. Ağaç ve gökyüzü PNG’leri korunur.

### Durumlar

Boşluk bulundu, yeni katman incelemede veya onaylı katman değiştirildi.

**İlgili ticket** [55.01](../../../specs/mvp-03-art-production-and-editing/55-parallax/tickets/01-parallax-preview-and-layer-correction.md)

## 23.3 · Layered delivery

**Artboard’lar**

- [ ] `23.3 · Export · Parallax2D scene and same-path mountain delivery · 1440`
- [ ] `23.3 · Export · Editable PSD with named transparent layers · 1440`

### İçerik ve eylemler

Godot sahnesi katman sırası ve oranları taşır. Dağ yeniden tesliminde aynı sahne ve diğer katmanlar korunur. Parallax2D en az 4.3 gerektirir, destek 25.01 matrisi ile doğrulanır. PSD’de adlar, saydamlık ve ayrı açılabilir/düzenlenebilir katmanlar gösterilir.

### Durumlar

Uyumsuz hedef, hazırlanan dosya, gerçek Godot/PSD açma sonucu. PSD yazıcısı 57.02’ye bağlıdır.

**İlgili ticket’lar** [56.01](../../../specs/mvp-03-art-production-and-editing/56-godot-parallax/tickets/01-godot-4-parallax2d-delivery.md) · [57.01](../../../specs/mvp-03-art-production-and-editing/57-psd-layered-export/tickets/01-layered-psd-delivery.md) · [57.02](../../../specs/mvp-03-art-production-and-editing/57-psd-layered-export/tickets/02-evaluate-psd-writers-for-layer-preservation.md)

**Spec** [54](../../../specs/mvp-03-art-production-and-editing/54-layer-separation/spec.md) · [55](../../../specs/mvp-03-art-production-and-editing/55-parallax/spec.md) · [56](../../../specs/mvp-03-art-production-and-editing/56-godot-parallax/spec.md) · [57](../../../specs/mvp-03-art-production-and-editing/57-psd-layered-export/spec.md)
