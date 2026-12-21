# 01 — Video to Sprite Sheet Conversion

**What to build:** Kullanıcının kendi çektiği video animasyon karelerine ve sprite sheet'e dönüştürülür.

**Blocked by:**

- [24.01 Sprite Sheet Creation](../../../mvp-02-godot-game-assets/24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

- [ ] Kullanıcının videosundan kareler çıkarılıp seçili sırada tek sheet hazırlanır.
- [ ] Kullanıcı sonucu görsel olarak kontrol eder.

- [ ] Kaynak medya ffprobe ile incelenir ve FFmpeg ile karelere çözülür. Seçilen sıra sheet’e taşınır.
- [ ] FFmpeg ve ffprobe aynı sabit dağıtım derlemesinden gelir. Seçilen codec desteği gerçek örnek videoda denenir ve dağıtılan derleme için lisans doğrulaması kaydedilir.

[Phase Specification](../spec.md)
