# 02 — Enforce Single-Writer Ownership During Concurrent Access

**What to build:** Masaüstü aynı projede iş yürütürken dış istemci ikinci yazan veya aynı işe yinelenen üretim başlatamaz; mevcut yürütücüye iletme ya da engelleme ilk olarak masaüstü ve CLI süreçleriyle doğrulanır.

**Blocked by:**

- [94.01 Generate and Export through the CLI](01-generate-and-export-through-the-cli.md) — tek yazma sahipliğine uyan CLI.
- [05.01 Track Queue and Candidate Slot Progress](../../../1-mvp/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.
- [94.04 Decide External Access Ownership and Host Boundaries](04-decide-external-access-ownership-and-host-boundaries.md) — seçilen sahiplik modeli.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [94.04 kararı](04-decide-external-access-ownership-and-host-boundaries.md) yönlendirmeyi seçerse dış istek mevcut yürütücüye iletilir; engellemeyi seçerse veri veya AI isteği oluşturmadan açıklanabilir hatayla durur. Host ve paket yerleşimi de bu karara göre uygulanır.

- [ ] Dış istek mevcut yürütücüye iletilir veya veri ve AI isteği oluşturmadan açıklanabilir engelle durur.
- [ ] Masaüstü aynı projede iş yürütürken CLI aynı işi yeniden başlatamaz; tamamlanan adaylar ve onaylı revizyonlar korunur.

[Phase Specification](../spec.md)
