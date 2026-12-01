# 01 — Retention and Cleanup

**What to build:** Kullanıcı aday ve geçici dosyaların ne kadar saklanacağını ayarlar.

**Blocked by:**

- [05.03 Handle Cancellation, Shutdown, and Logging](../../../1-mvp/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) — kapanıştan sonra uzlaştırılan iş ve çıktı kayıtları.
- [18.02 Keep Each Export Bound to Its Source Revision](../../../1-mvp/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Kullanıcı aday ve geçici dosyalar için saklama süresini ayarlar, temizlik sonrasında onaylı revizyonlar, korunması gereken kaynaklar ve geçerli teslimler erişilebilir kalır.
- [ ] Süreyi aşan geçici örnek temizlenir. Aynı projedeki onaylı Revision, ona bağlı Source ve geçerli teslim yeniden açılır.

[Phase Specification](../spec.md)
