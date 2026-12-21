# 26 · Quality Control

Ortak: [DS](../design-system.md) · [PNG Export](../mvp-01-single-image-production/09-png-export.md) · [Godot Delivery](../mvp-02-godot-game-assets/13-godot-delivery.md). Teslim öncesi kontrollerin ortak denetim bileşimi.

**Yüzey sınırı:** 26.1 ayrı bir teslim ekranı değildir; kontroller PNG Export ve Godot Delivery içinde gösterilir, bu Paper sayfası ortak denetim bileşiminin sahibidir. Düzeltme mevcut editöre veya açık hedefli AI yeniden üretimine yönlenir.

**Paper çizim durumu (21 Aralık 2026):** [26 · Quality Control](https://app.paper.design/file/01MABXWPRDTW5GECZ2P4H2GK62/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 26.1 · Pre-delivery checks | Ölçü, alfa, loop ve atlas kontrolleri, düzeltme yolu |

## 26.1 · Pre-delivery checks

**Artboard’lar**

- [ ] `26.1 · Quality Control · Passing 64 px sprite and loop checks · 1440`
- [ ] `26.1 · Quality Control · Missing output state and atlas coverage · 1440`
- [ ] `26.1 · Quality Control · Suspect identity or clipping and review route · 1440`

### İçerik ve eylemler

Seçili hedef/Revision için gerçek ölçü, alfa, grid/palet, siluet, boş/kırpılan hücre, son–ilk loop, yön ve atlas kapsamını göster. Eksik durum, hata nedeni ve mevcut editöre veya açık hedefli AI yeniden üretimine geçiş okunur. Şüpheli kimlik veya katman kullanıcı onayı ister.

### Durumlar

Uygun, eksik, şüpheli veya başarısız kontrol. Yerel kontroller kayıtlı girdilerle çevrimdışı ve sıfır AI gönderimiyle çalışır.

**İlgili ticket** [66.01](../../../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/01-pre-delivery-quality-control.md)

**Spec** [66](../../../specs/mvp-03-art-production-and-editing/66-quality-control/spec.md)
