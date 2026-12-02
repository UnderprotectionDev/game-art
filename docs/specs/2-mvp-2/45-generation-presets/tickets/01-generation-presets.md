# 01 — Generation Presets

**What to build:** Kullanıcı yeniden kullanacağı ölçü ve seçenekleri 32px kahraman gibi adlandırılmış Generation Preset olarak kaydedip yükler; preset Recipe değildir.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] 32px kahraman preset'i kaydedilir, sonraki üretimde aynı ayarlar yüklenip kullanıcı yeni aday üretimini başlatabilir.
- [ ] Preset yeniden yüklendiğinde kayıtlı hedef ölçü ve üretim seçenekleri formda görünür.
- [ ] Desteksiz native seçenek içeren eski preset yüklenirse uyumsuz alanlar görünür ve gönderilmez.

[Phase Specification](../spec.md)
