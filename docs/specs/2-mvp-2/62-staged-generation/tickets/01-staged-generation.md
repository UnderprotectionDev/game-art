# 01 — Staged Generation

**What to build:** App-server gerçek ara model görsellerini sunmaz. Native ara görsel seçici kapalıdır. Gerçek item/turn durumları ve tamamlanan PNG gösterilir; kullanıcı ayrı taslak ve refine üretimi başlatabilir. Gerçek model partial yalnız gelecekte destek doğrulanırsa görünür.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** Native partial şu an yok; gerçek destek gelecekte doğrulanırsa ara görsel olayları ayrıca sınanır.

- [ ] Native partial kapalı; provider isteğine partial_images parametresi eklenmez.
- [ ] Gerçek item başlangıcı/tamamlanması ve turn terminal durumu gösterilir; doğrulanmış tamamlanan araç PNG’si final aday olarak görünür, ara görsel olarak değil.
- [ ] Terminal olay gecikirse doğrulanan PNG korunur ve iş tamamlandı sayılmaz (iş yaşam döngüsü kuralları). Yapay yüzde veya sahte ara kare yoktur.
- [ ] İsteğe bağlı taslak/refine yalnız ayrı kullanıcı isteğiyle iki farklı tamamlanan iş olarak çalışır; otomatik ek AI isteği açılmaz.

[Phase Specification](../spec.md)
