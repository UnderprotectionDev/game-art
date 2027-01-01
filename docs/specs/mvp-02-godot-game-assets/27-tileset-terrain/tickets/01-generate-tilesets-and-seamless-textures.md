# 01 — Generate Tilesets and Seamless Textures

**What to build:** Platformer örneği gibi seçilen çevre için tekrar kullanılabilir tile parçaları oluşturulur. Yerel işleme fizibilitesi örnek görüntüyle sınanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [27.03 Evaluate Tileset and Terrain Transition Algorithms](03-evaluate-tileset-and-terrain-transition-algorithms.md) — seçilen tileset işleme yöntemi.

**Status:** implemented — verified locally on compiled macOS Electron (28 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

**Scope condition:** [27.03 kararı](03-evaluate-tileset-and-terrain-transition-algorithms.md) hangi adımların yerel algoritmayla, hangilerinin AI üretimiyle yapılacağını belirler; yerel adımlar çevrimdışı çalışır.

- [x] Tekrar kullanılabilir tile parçaları ve seamless doku üretilir.
- [x] Platformer örneğinden oluşturulan tile parçaları sonuçta tek tek incelenebilir.

## Doğrulama

Derlenmiş uygulamada [tileset yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/tilesets.verify.ts) sahte Codex ile çalıştı. Sahte Codex 27.03'te gerçek Codex'in çizdiği görselleri geri verir. Bu ticket yeni gerçek istek yapmadı. Platform görseli 23 tile'a bölündü, 144 birleşimin 144'ü uydu ve set 768×128 tek PNG olarak onaylandı. Toprak dokusunun karşı kenarlarında farklı kalan 63 ve 58 piksel hazırlıktan sonra 0'a indi ve 64×64 tile onaylandı. Rust testleri eksik tile, ince parça, ek tile, yeniden üretme, Palette Lock ve kayıp iş günlüğü yollarını sınar.

**Güncel durum (1 Ocak 2027):** Bir adayın onayı diğerlerini kapatmaz ve onaylı doku tek başına Godot’ya gönderilebilir. [Ürün kararı](../../../../prd/decisions.md).

[Phase Specification](../spec.md)
