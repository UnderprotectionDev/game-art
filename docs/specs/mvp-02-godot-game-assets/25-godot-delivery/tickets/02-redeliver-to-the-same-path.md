# 02 — Redeliver to the Same Path

**What to build:** Kullanıcı yeniden teslimi açıkça başlatır; aynı res:// yolunda güncel PNG yazılarak editörün mevcut import ayarları ve sahne bağlantıları korunur.

**Blocked by:**

- [25.01 Deliver to a Fixed Location in the Godot Project](01-deliver-to-a-fixed-location-in-the-godot-project.md) — Godot proje köküne sabit teslim.
- [18.02 Keep Each Export Bound to Its Source Revision](../../../mvp-01-single-image-production/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.

**Status:** completed

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Yeniden teslim aynı `res://` yolunu kullanır ve mevcut sahne bağlantıları korunur.
- [x] Gerçek Godot 4 editörü açıkken onaylı PNG sabit klasöre yazılır, aynı yolda yeniden teslimde otomatik içe aktarım gerçekleşir; .import ayarları ve sahne bağlantıları korunur, adaylar görünmez.

[25.02 kabul ve uyumluluk kaydı](../evidence/25-02-acceptance.md)

[Phase Specification](../spec.md)
