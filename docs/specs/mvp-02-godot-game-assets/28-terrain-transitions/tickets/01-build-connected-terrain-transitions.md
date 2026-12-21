# 01 — Build Connected Terrain Transitions

**What to build:** Çim–toprak ve taş–kar örneklerinde ayrı atlaslar, ortak taban tile kimliği ve kenar ilişkileriyle hazırlanır.

**Blocked by:**

- [27.01 Generate Tilesets and Seamless Textures](../../27-tileset-terrain/tickets/01-generate-tilesets-and-seamless-textures.md) — tekrar kullanılabilir taban tile ve doku.
- [27.03 Evaluate Tileset and Terrain Transition Algorithms](../../27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) — seçilen arazi geçişi yöntemi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

**Scope condition:** [27.03 kararı](../../27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) hangi adımların yerel algoritmayla, hangilerinin AI üretimiyle yapılacağını belirler; yerel adımlar çevrimdışı çalışır.

- [ ] Ayrı geçiş setleri ortak taban tile ile uyumlu birleşir.
- [ ] Çim–toprak ve taş–kar geçiş atlasları ortak taban tile ile hazırlanır.
- [ ] Uyumlu yatay/dikey kenarları RGBA ile karşılaştır; gerçek Godot fırçasıyla geçişler doğrulanır ve boş alan sınırı ayrıca sınanır.
- [ ] 64×64 çim/toprak profilinde 32 tile atlas ve 256 yatay + 256 dikey uyumlu kenar çifti beklenir; eşleşen kenarlar decode RGBA olarak birebir, uyuşmayan çiftler raporlanır.

[Phase Specification](../spec.md)
