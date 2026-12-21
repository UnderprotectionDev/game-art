# 01 — Generate and Export through the CLI

**What to build:** Dış ajan yerel CLI ile aynı Rust ürün komutlarından üretim ve dışa aktarımı yürütür; ayrı ürün mantığı oluşturulmaz.

**Blocked by:**

- [04.02 Enforce Single-Writer Ownership](../../../mvp-01-single-image-production/04-projects/tickets/02-enforce-single-writer-ownership.md) — tek yazma sahipliği ve güvenli devir.
- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [18.01 Validate the Exported PNG](../../../mvp-01-single-image-production/18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] CLI ilk yazma isteğinden itibaren projenin tek yazma sahipliği kuralını uygular. Codex ajanı CLI üzerinden GameArtCraft ile üretim ve dışa aktarım tamamlar.
- [ ] CLI doğrudan Rust çekirdeğini çağırır ve masaüstüyle aynı ürün davranışını kullanır.

[Phase Specification](../spec.md)
