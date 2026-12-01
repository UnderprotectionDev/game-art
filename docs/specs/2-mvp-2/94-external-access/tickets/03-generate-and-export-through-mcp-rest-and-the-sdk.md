# 03 — Generate and Export through MCP, REST, and the SDK

**What to build:** Her üç istemciyle aynı ürün komutları üzerinden üretim ve dışa aktarımın tamamlandığı ayrı ayrı sınanır; host ve paket yerleşimi 94.04’te seçilir.

**Blocked by:**

- [94.02 Enforce Single-Writer Ownership During Concurrent Access](02-enforce-single-writer-ownership-during-concurrent-access.md) — dış isteğin yetkili yürütücüye iletilmesi veya güvenle engellenmesi.
- [94.04 Decide External Access Ownership and Host Boundaries](04-decide-external-access-ownership-and-host-boundaries.md) — seçilen host, SDK ve MCP yerleşimi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [94.04 kararı](04-decide-external-access-ownership-and-host-boundaries.md) yönlendirmeyi seçerse dış istek mevcut yürütücüye iletilir; engellemeyi seçerse veri veya AI isteği oluşturmadan açıklanabilir hatayla durur. Host ve paket yerleşimi de bu karara göre uygulanır.

- [ ] MCP, REST ve SDK istemcileri aynı ürün komutlarıyla üretim ve dışa aktarım tamamlar.
- [ ] Masaüstünde çalışan iş varken CLI, REST, SDK ve MCP istemcileri aynı üretim ve dışa aktarım davranışını kullanır. Aynı işi ikinci kez başlatma ve ikinci yazan girişimleri veri/AI isteği çoğalmadan yönlendirilir veya engellenir.

[Phase Specification](../spec.md)
