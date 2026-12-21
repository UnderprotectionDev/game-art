# 01 — Deliver to a Fixed Location in the Godot Project

**What to build:** Godot proje kökü bir kez seçilir, yalnız teslimler sabit klasörde motor tarafından içe alınır. Aday ve geçici dosyalar import listesinde görünmez.

**Blocked by:**

- [18.01 Validate the Exported PNG](../../../mvp-01-single-image-production/18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

- [ ] Teslimler seçilen projede sabit klasöre yazılır; aday ve geçici dosyalar içe aktarmaya girmez.
- [ ] Godot proje kökü projede bir kez seçilir ve sonraki teslimler aynı sabit klasöre yazılır.
- [ ] Manuel kanıt: Gerçek Godot 4 projesinde aday ve geçici klasörlerin içe aktarmaya girmediği (örneğin `.gdignore`) ve proje klasörü Godot kökünün dışındayken davranış denenip kaydedilir.
- [ ] Gerçek import için uygun kararlı Godot 4 sürümü seçilir ve gerekçesi/desteklenen hedef matrisi kabul kaydına yazılır; yalnız test edilen sürüm ve özellikler destekli gösterilir. Sonraki Godot teslimleri kendi özellik sınırlarını ekler.

[Phase Specification](../spec.md)
