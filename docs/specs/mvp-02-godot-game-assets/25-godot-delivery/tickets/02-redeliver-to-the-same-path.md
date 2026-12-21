# 02 — Redeliver to the Same Path

**What to build:** Kullanıcı yeniden teslimi açıkça başlatır; aynı res:// yolunda güncel PNG yazılarak editörün mevcut import ayarları ve sahne bağlantıları korunur.

**Blocked by:**

- [25.01 Deliver to a Fixed Location in the Godot Project](01-deliver-to-a-fixed-location-in-the-godot-project.md) — Godot proje köküne sabit teslim.
- [18.02 Keep Each Export Bound to Its Source Revision](../../../mvp-01-single-image-production/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

- [ ] Yeniden teslim aynı `res://` yolunu kullanır ve mevcut sahne bağlantıları korunur.
- [ ] Gerçek Godot 4 editörü açıkken onaylı PNG sabit klasöre yazılır, aynı yolda yeniden teslimde otomatik içe aktarım gerçekleşir; .import ayarları ve sahne bağlantıları korunur, adaylar görünmez.

[Phase Specification](../spec.md)
