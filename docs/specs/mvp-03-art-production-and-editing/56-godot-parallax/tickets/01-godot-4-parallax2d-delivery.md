# 01 — Godot 4 Parallax2D Delivery

**What to build:** Parallax2D sahnesi katman sırasını ve önizlemedeki kaydırma oranlarını taşır; yalnız değişen katman yeniden teslim edilince sahne ve diğer onaylı katmanlar korunur. Teslim, 25.01 hedef uyumluluk matrisinden uygun Godot sürümünde gerçek bir Parallax2D sahnesiyle doğrulanır.

**Blocked by:**

- [55.01 Parallax Preview and Layer Correction](../../55-parallax/tickets/01-parallax-preview-and-layer-correction.md) — önizlemede sınanmış katman sırası ve hızları.
- [25.02 Redeliver to the Same Path](../../../mvp-02-godot-game-assets/25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) — kararlı yola yeniden teslim ve korunmuş sahne bağlantıları.
- [25.01 Deliver to a Fixed Location in the Godot Project](../../../mvp-02-godot-game-assets/25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) — hedef Godot uyumluluk matrisi.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

- [ ] Godot Parallax2D sahnesinde aynı kamera hareketi önizlemeyle aynı kaydırma oranlarını verir.
- [ ] Dağ PNG'sini yeniden teslim etmek sahneyi ve diğer katmanları değiştirmez.

- [ ] Parallax2D için en az Godot 4.3 gerekir. 25.01 uyumluluk matrisi, kullanılan gerçek test sürümü ve import sonucu birlikte belgelenir. Yeniden teslim yalnız değişen katmanı günceller.

[Phase Specification](../spec.md)
