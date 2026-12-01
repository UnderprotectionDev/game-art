# 02 — Start Generation from an Asset Task

**What to build:** Henüz karşılanmayan ihtiyaç için üretim işi başlatılır; Generation Job kimliği Asset Task kimliğinin yerini almaz.

**Blocked by:**

- [68.01 Create an Asset Task List](01-create-an-asset-task-list.md) — izlenebilir açık içerik ihtiyaçları.
- [05.01 Track Queue and Candidate Slot Progress](../../../1-mvp/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Açık ihtiyaç için yeni Generation Job başlatılabilir.
- [ ] Açık goblin saldırı ihtiyacından başlatılan iş ihtiyaca bağlanır; ihtiyacın üretim ve onay durumları ayrı izlenir.

[Phase Specification](../spec.md)
