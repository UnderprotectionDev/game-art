# 01 — Build Connected Terrain Transitions

**What to build:** Çim–toprak ve taş–kar örneklerinde ayrı atlaslar, ortak taban tile kimliği ve kenar ilişkileriyle hazırlanır.

**Blocked by:**

- [27.01 Generate Tilesets and Seamless Textures](../../27-tileset-terrain/tickets/01-generate-tilesets-and-seamless-textures.md) — tekrar kullanılabilir taban tile ve doku.
- [27.03 Evaluate Tileset and Terrain Transition Algorithms](../../27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) — seçilen arazi geçişi yöntemi.

**Status:** implemented — verified locally on compiled Windows Electron (28 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

**Scope condition:** [27.03 kararı](../../27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) hangi adımların yerel algoritmayla, hangilerinin AI üretimiyle yapılacağını belirler; yerel adımlar çevrimdışı çalışır.

- [x] Ayrı geçiş setleri ortak taban tile ile uyumlu birleşir.
- [x] Çim–toprak ve taş–kar geçiş atlasları ortak taban tile ile hazırlanır.
- [x] Uyumlu yatay/dikey kenarları RGBA ile karşılaştır; gerçek Godot fırçasıyla geçişler doğrulanır ve boş alan sınırı ayrıca sınanır.
- [x] 64×64 çim/toprak profilinde 32 tile atlas ve 256 yatay + 256 dikey uyumlu kenar çifti beklenir; eşleşen kenarlar decode RGBA olarak birebir, uyuşmayan çiftler raporlanır.

## Doğrulama

Derlenmiş uygulamada [arazi yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/terrain.verify.ts) çevrimdışı çalıştı. 64×64 çim–toprak ve kar–taş atlasları 32'şer tile ile hazırlandı ve onaylandı. İkisinde de 256 yatay ve 256 dikey çift RGBA olarak birebir uydu. Bir tile Editor'de silinince uymayan çiftler listelendi, **Match this edge** onları giderdi. [Rust testleri](../../../../../crates/core/tests/terrain.rs) ortak dokunun iki ayrı atlasta aynı tile'ı verdiğini, bozuk kenarın yalnız kendi 8 çiftini bozduğunu ve 16–128 piksel ile HD sonuçlarını sınar.

Godot 4.8'in arazi fırçası her atlasla bir yol ve bir ada boyadı. Her zeminde 432 komşu çiftin tümü uydu. Boş alan sınırı ayrıca sınandı: hiçbir tile boşluğa bitmediği için doldurulan alanın en dış 56 hücresi boş kalıyor, alt dokuda bunların yanında 9 çift uymuyor. Bu sınırı 29.01 ele alır. Çim ve toprak 27.03'ün gerçek Codex görselleridir. Kar ve taş test için çizilmiş örneklerdir. [Çim–toprak](../evidence/28-01-grass-dirt.png) · [Kar–taş, Godot](../evidence/28-01-snow-stone-godot.png)

**Güncel durum (1 Ocak 2027):** Önerilen ad “Grass on dirt” biçimindedir. [Ürün kararı](../../../../prd/decisions.md).

[Phase Specification](../spec.md)
