# 01 — Retention and Cleanup

**What to build:** Kullanıcı aday ve geçici dosyaların ne kadar saklanacağını ayarlar.

**Blocked by:**

- [05.03 Handle Cancellation, Shutdown, and Logging](../../../mvp-01-single-image-production/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) — kapanıştan sonra uzlaştırılan iş ve çıktı kayıtları.
- [18.02 Keep Each Export Bound to Its Source Revision](../../../mvp-01-single-image-production/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Kullanıcı aday ve geçici dosyalar için saklama süresini ayarlar, temizlik sonrasında onaylı revizyonlar, korunması gereken kaynaklar ve geçerli teslimler erişilebilir kalır.
- [ ] Süreyi aşan geçici örnek temizlenir. Aynı projedeki onaylı Revision, ona bağlı Source ve geçerli teslim yeniden açılır.

[Phase Specification](../spec.md)
