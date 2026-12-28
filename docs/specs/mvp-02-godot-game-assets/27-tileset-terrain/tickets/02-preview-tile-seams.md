# 02 — Preview Tile Seams

**What to build:** Bir tile veya dokunun birden çok tekrarını yan yana incelemek, dikiş ve uyumsuz komşu kenar sorunlarını görmeyi sağlar.

**Blocked by:**

- [27.01 Generate Tilesets and Seamless Textures](01-generate-tilesets-and-seamless-textures.md) — tekrar kullanılabilir taban tile ve doku.

**Status:** implemented — verified locally on compiled macOS Electron (28 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [x] Tile'lar döşenmiş hâlde dikiş kusurları için önizlenir.
- [x] Platformer tile'ları tekrar eden görünümde döşenir; kenar dikişi yerel önizlemede fark edilir ve giderilmiş sonuç değerlendirilebilir.

## Doğrulama

Derlenmiş uygulamada [tileset yolculukları](../../../../../.claude/skills/verify-gameartcraft/journeys/tilesets.verify.ts) sahte Codex ile çalıştı. Set iki ayrı zeminde ve tek tek tile olarak, doku 1 tile, 3 × 3 ve Fill olarak döşendi. Bir tile'ın kenarı Editor'de tek taraftan ve iki taraftan silindi. İki durumda da uyan birleşim sayısı düştü ve birleşim zeminde yerinde işaretlendi. Geri alınca sayı yeniden 144 / 144 oldu. Dokuda silinen 13 kenar pikseli sıçrama olarak sayıldı, geri alınca 0'a indi. İki zeminde de yan yana gelmeyen tile'ların birleşimi kendi çevresiyle gösterilir. Renderer testi 144 ve 338 birleşimin hepsinin bir yeri olduğunu sınar.

[Phase Specification](../spec.md)
