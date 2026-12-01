# 02 — Create an Animated Equipment Sheet

**What to build:** Yürüyüş sırasında ayrı katman aynı hücre düzeniyle oynatılır; pelerinin açılıp kapanması gövde klibinin dönüşümü ya da yeniden üretimini gerektirmez.

**Blocked by:**

- [41.01 Align an Equipment Layer](01-align-an-equipment-layer.md) — gövdeye hizalanmış bağımsız ekipman.
- [24.01 Sprite Sheet Creation](../../24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Pelerin sheet’i gövdeyi yeniden üretmeden aynı hücre düzeninde açılıp kapanır, omuz hizasını ve öndeki kolu korur.
- [ ] Gövde ve ayrı pelerin sheet'i birlikte hareket eder; pelerin her karede omza oturur, kol öne geçince örtülmez ve açılıp kapatıldığında gövde yeniden üretilmez.

[Phase Specification](../spec.md)
