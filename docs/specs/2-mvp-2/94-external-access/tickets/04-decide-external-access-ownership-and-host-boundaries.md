# 04 — Decide External Access Ownership and Host Boundaries

**What to build:** Dış erişimde tek yazma sahipliğinin nasıl korunacağı (mevcut yürütücüye yönlendirme mi, ikinci yazanı engelleme mi) ile HTTP/OpenAPI host’unun çalışma zamanı ve konumu, SDK paket sınırı ve MCP adaptörünün yerleşimi (EXP-007) karara bağlanır. CLI’nin doğrudan Rust çekirdeğini çağırması zaten karardır.

**Blocked by:**

- [94.01 Generate and Export through the CLI](01-generate-and-export-through-the-cli.md) — ikinci süreç olarak kullanılacak CLI.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Masaüstü bir aday için istek sürerken CLI aynı projede yazmayı dener; yönlendirme ve engelleme seçenekleri iki gerçek süreçle denenir ve iş günlüğü ile sağlayıcının aldığı istekler karşılaştırılır.
- [ ] HTTP host’u, SDK paket sınırı ve MCP adaptörü için seçenekler ve gerekçeleri yazılır.
- [ ] Yazılı karar seçilen sahiplik modelini ve yerleşimleri içerir; CLI, REST, SDK veya MCP kapsamından hiçbirini kaldırmaz.

[Phase Specification](../spec.md)
