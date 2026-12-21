# 01 — Fulfilling Asset Tasks from an Archive

**What to build:** Benzer adlı klipler kaynak yollarıyla gösterilir ve oynatılır; yalnız kullanıcının onayladığı dosya ilgili ihtiyaca bağlanır. Eşleşmeyen saldırı gibi ihtiyaçlar açık kalır ve seçili yürüyüş tekrar üretilmez.

**Blocked by:**

- [69.02 Import the Selected Archive Version](../../69-archive-folder-linking/tickets/02-import-the-selected-archive-version.md) — kullanıcının seçtiği, diske bağımlı olmayan arşiv sürümü.
- [68.03 Fulfill an Asset Task with an Approved Revision](../../68-asset-task-list/tickets/03-fulfill-an-asset-task-with-an-approved-revision.md) — onaylı varlığı ihtiyaca bağlama.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Aynı adlı iki yürüyüş klibi oynatılır.
- [ ] Kullanıcı seçtiğinde yalnız goblin yürüyüş ihtiyacı karşılanır, saldırı açık kalır ve yeni yürüyüş AI işi oluşmaz.
- [ ] Uygulamanın ihtiyaç için önerdiği benzer kliplerin kaynak yolları görünür. Kullanıcı oynatıp seçtiği sürümü projeye alıp onaylayınca yalnız bu Revision ilgili ihtiyaca bağlanır.

[Phase Specification](../spec.md)
