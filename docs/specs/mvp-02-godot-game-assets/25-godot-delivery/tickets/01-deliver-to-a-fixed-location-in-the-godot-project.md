# 01 — Deliver to a Fixed Location in the Godot Project

**What to build:** Godot proje kökü bir kez seçilir, yalnız teslimler sabit klasörde motor tarafından içe alınır. Aday ve geçici dosyalar import listesinde görünmez.

**Blocked by:**

- [18.01 Validate the Exported PNG](../../../mvp-01-single-image-production/18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.

**Status:** completed

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Teslimler seçilen projede sabit klasöre yazılır; aday ve geçici dosyalar içe aktarmaya girmez.
- [x] Godot proje kökü projede bir kez seçilir ve sonraki teslimler aynı sabit klasöre yazılır.
- [x] Manuel kanıt: Gerçek Godot 4 projesinde aday ve geçici klasörlerin içe aktarmaya girmediği (örneğin `.gdignore`) ve proje klasörü Godot kökünün dışındayken davranış denenip kaydedilir.
- [x] Gerçek import için uygun kararlı Godot 4 sürümü seçilir ve gerekçesi/desteklenen hedef matrisi kabul kaydına yazılır; yalnız test edilen sürüm ve özellikler destekli gösterilir. Sonraki Godot teslimleri kendi özellik sınırlarını ekler.

[25.01 kabul ve uyumluluk kaydı](../evidence/25-01-acceptance.md)

[Phase Specification](../spec.md)
