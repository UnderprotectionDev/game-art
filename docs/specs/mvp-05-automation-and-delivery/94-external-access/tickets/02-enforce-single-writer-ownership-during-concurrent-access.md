# 02 — Enforce Single-Writer Ownership During Concurrent Access

**What to build:** Masaüstü aynı projede iş yürütürken dış istemci ikinci yazan veya aynı işe yinelenen üretim başlatamaz; mevcut yürütücüye iletme ya da engelleme ilk olarak masaüstü ve CLI süreçleriyle doğrulanır.

**Blocked by:**

- [94.01 Generate and Export through the CLI](01-generate-and-export-through-the-cli.md) — tek yazma sahipliğine uyan CLI.
- [05.01 Track Queue and Candidate Slot Progress](../../../mvp-01-single-image-production/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.
- [94.04 Decide External Access Ownership and Host Boundaries](04-decide-external-access-ownership-and-host-boundaries.md) — seçilen sahiplik modeli.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

**Scope condition:** [94.04 kararı](04-decide-external-access-ownership-and-host-boundaries.md) yönlendirmeyi seçerse dış istek mevcut yürütücüye iletilir; engellemeyi seçerse veri veya AI isteği oluşturmadan açıklanabilir hatayla durur. Host ve paket yerleşimi de bu karara göre uygulanır.

- [ ] Dış istek mevcut yürütücüye iletilir veya veri ve AI isteği oluşturmadan açıklanabilir engelle durur.
- [ ] Masaüstü aynı projede iş yürütürken CLI aynı işi yeniden başlatamaz; tamamlanan adaylar ve onaylı revizyonlar korunur.

[Phase Specification](../spec.md)
