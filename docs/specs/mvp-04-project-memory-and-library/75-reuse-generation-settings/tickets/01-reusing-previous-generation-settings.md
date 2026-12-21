# 01 — Reusing Previous Generation Settings

**What to build:** Önceki Generation Record’dan ayarlar yeni üretim için yüklenir; yeni üretimi kullanıcı başlatır, revizyon geri alma ile karıştırılmaz.

**Blocked by:**

- [17.04 Inspect Generation Details and Lineage](../../../mvp-01-single-image-production/17-library/tickets/04-inspect-generation-details-and-lineage.md) — kaynak ilişkisi ve önceki üretim ayarları.
- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Önceki üretimin prompt ve ayarları kayıttan yüklenir, kullanıcı bunlarla açıkça yeni üretim başlatabilir.
- [ ] Önceki çıktı korunur.
- [ ] Önceki ayarları yeniden kullanma yeni AI işi olarak gösterilir; birebir dosya tekrarında 0 AI çağrısı ve SHA eşitliği doğrulanır.

[Phase Specification](../spec.md)
