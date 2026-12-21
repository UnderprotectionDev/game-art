# 01 — Staged Generation

**What to build:** App-server gerçek ara model görsellerini sunmaz. Native ara görsel seçici kapalıdır. Gerçek item/turn durumları ve tamamlanan PNG gösterilir; kullanıcı ayrı taslak ve refine üretimi başlatabilir. Gerçek model partial yalnız gelecekte destek doğrulanırsa görünür.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

**Scope condition:** Native partial şu an yok; gerçek destek gelecekte doğrulanırsa ara görsel olayları ayrıca sınanır.

- [ ] Native partial kapalı; provider isteğine partial_images parametresi eklenmez.
- [ ] Gerçek item başlangıcı/tamamlanması ve turn terminal durumu gösterilir; doğrulanmış tamamlanan araç PNG’si final aday olarak görünür, ara görsel olarak değil.
- [ ] Terminal olay gecikirse doğrulanan PNG korunur ve iş tamamlandı sayılmaz (iş yaşam döngüsü kuralları). Yapay yüzde veya sahte ara kare yoktur.
- [ ] İsteğe bağlı taslak/refine yalnız ayrı kullanıcı isteğiyle iki farklı tamamlanan iş olarak çalışır; otomatik ek AI isteği açılmaz.

[Phase Specification](../spec.md)
