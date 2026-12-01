# 01 — Generate and Export through the CLI

**What to build:** Dış ajan yerel CLI ile aynı Rust ürün komutlarından üretim ve dışa aktarımı yürütür; ayrı ürün mantığı oluşturulmaz.

**Blocked by:**

- [04.02 Enforce Single-Writer Ownership](../../../1-mvp/04-projects/tickets/02-enforce-single-writer-ownership.md) — tek yazma sahipliği ve güvenli devir.
- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [18.01 Validate the Exported PNG](../../../1-mvp/18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] CLI ilk yazma isteğinden itibaren projenin tek yazma sahipliği kuralını uygular. Codex ajanı CLI üzerinden GameArtCraft ile üretim ve dışa aktarım tamamlar.
- [ ] CLI doğrudan Rust çekirdeğini çağırır ve masaüstüyle aynı ürün davranışını kullanır.

[Phase Specification](../spec.md)
