# 01 — Reusing Previous Generation Settings

**What to build:** Önceki Generation Record’dan ayarlar yeni üretim için yüklenir; yeni üretimi kullanıcı başlatır, revizyon geri alma ile karıştırılmaz.

**Blocked by:**

- [17.04 Inspect Generation Details and Lineage](../../../1-mvp/17-library/tickets/04-inspect-generation-details-and-lineage.md) — kaynak ilişkisi ve önceki üretim ayarları.
- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Önceki üretimin prompt ve ayarları kayıttan yüklenir, kullanıcı bunlarla açıkça yeni üretim başlatabilir.
- [ ] Önceki çıktı korunur.
- [ ] Önceki ayarları yeniden kullanma yeni AI işi olarak gösterilir; birebir dosya tekrarında 0 AI çağrısı ve SHA eşitliği doğrulanır.

[Phase Specification](../spec.md)
