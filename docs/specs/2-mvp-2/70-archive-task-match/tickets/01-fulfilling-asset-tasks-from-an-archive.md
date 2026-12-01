# 01 — Fulfilling Asset Tasks from an Archive

**What to build:** Benzer adlı klipler kaynak yollarıyla gösterilir ve oynatılır; yalnız kullanıcının onayladığı dosya ilgili ihtiyaca bağlanır. Eşleşmeyen saldırı gibi ihtiyaçlar açık kalır ve seçili yürüyüş tekrar üretilmez.

**Blocked by:**

- [69.02 Import the Selected Archive Version](../../69-archive-folder-linking/tickets/02-import-the-selected-archive-version.md) — kullanıcının seçtiği, diske bağımlı olmayan arşiv sürümü.
- [68.03 Fulfill an Asset Task with an Approved Revision](../../68-asset-task-list/tickets/03-fulfill-an-asset-task-with-an-approved-revision.md) — onaylı varlığı ihtiyaca bağlama.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Aynı adlı iki yürüyüş klibi oynatılır.
- [ ] Kullanıcı seçtiğinde yalnız goblin yürüyüş ihtiyacı karşılanır, saldırı açık kalır ve yeni yürüyüş AI işi oluşmaz.
- [ ] Uygulamanın ihtiyaç için önerdiği benzer kliplerin kaynak yolları görünür. Kullanıcı oynatıp seçtiği sürümü projeye alıp onaylayınca yalnız bu Revision ilgili ihtiyaca bağlanır.

[Phase Specification](../spec.md)
