# 22 · Pixel Fonts

Ortak: [DS](../design-system.md) · [Godot Delivery](../mvp-02-godot-game-assets/13-godot-delivery.md). Bitmap glif çalışma yüzeyi kullanıcı metnini, ölçüleri ve ayrı glif düzenlemesini bir arada tutar.

**Yüzey sınırı:** 22.1 glif seti, metin önizlemesi ve tek glif onarımının çalışma yüzeyidir. 22.2 BMFont teslimidir ve 13 Godot Delivery’nin hazırlama ve doğrulama desenini taşır.

**Paper çizim durumu (21 Aralık 2026):** [22 · Pixel Fonts](https://app.paper.design/file/01MABXWFAEK5DFCBXGKF703Q8X/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 22.1 · Glyph set and text preview | Örnek metin, atlas, eksik glif, tek glif onarımı |
| 22.2 · BMFont delivery | Atlas ve FNT, yerel/Godot ölçü karşılaştırması |

## 22.1 · Glyph set and text preview

**Artboard’lar**

- [ ] `22.1 · Pixel Font · ASCII and Turkish coverage · 1440`
- [ ] `22.1 · Pixel Font · Missing glyphs in Görev eşyaları · 1440`
- [ ] `22.1 · Pixel Font · Suspicious shape and one-glyph repair · 1440`

### İçerik ve eylemler

Örnek metin ve atlası birlikte göster. Eksik/beklenmeyen/yinelenen codepoint, yakın şekil, baseline, advance ve çakışmayı göster. 107 codepoint örnek profilinde mevcut çizgi kalınlığında tek glif tamamlanır, diğer glifler korunur. Okunabilirlik kullanıcı onayına gider.

### Durumlar

Eksik glif, şemaya uymayan AI çıktısı, destek yok, zaman aşımı veya kota. Yerel bitmap tamamlama çalışır ve otomatik AI yeniden gönderimi oluşmaz.

**İlgili ticket’lar** [53.01](../../../specs/mvp-03-art-production-and-editing/53-pixel-font/tickets/01-generate-a-pixel-font.md) · [53.02](../../../specs/mvp-03-art-production-and-editing/53-pixel-font/tickets/02-complete-missing-glyphs.md) · [53.04](../../../specs/mvp-03-art-production-and-editing/53-pixel-font/tickets/04-evaluate-the-pixel-font-pipeline.md)

## 22.2 · BMFont delivery

**Artboard’lar**

- [ ] `22.2 · BMFont · Atlas and FNT with variable glyph widths · 1440`
- [ ] `22.2 · BMFont · Local and Godot text measurement · 1440`

### İçerik ve eylemler

Atlas ve FNT, karakter kodu, hücre, advance ve aralık değerleriyle hazırlanır. “i” ve “m” farklı genişlikte. Aynı örnek cümlenin yerel genişliği ve gerçek Godot ölçüsü karşılaştırılır.

### Durumlar

Yerel doğrulama hazır, eksik/çakışan glif engeli veya gerçek import sonucu.

**İlgili ticket** [53.03](../../../specs/mvp-03-art-production-and-editing/53-pixel-font/tickets/03-deliver-a-bmfont.md)

**Spec** [53](../../../specs/mvp-03-art-production-and-editing/53-pixel-font/spec.md)
