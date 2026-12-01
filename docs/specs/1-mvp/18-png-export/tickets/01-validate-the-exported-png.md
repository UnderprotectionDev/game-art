# 01 — Validate the Exported PNG

**What to build:** Onaylı Revision hedef ölçüyle yazılır ve çıkan PNG okunarak saydamlık ile pixel art için blok ve palet doğruluğu sınanır.

**Blocked by:**

- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [10.02 Scale by an Integer Factor](../../10-pixel-grid-scaling/tickets/02-scale-by-an-integer-factor.md) — RGBA değerlerini koruyan tam sayı ölçekleme.
- [11.02 Reopen an Exported PNG at Its Actual Size](../../11-real-size-view/tickets/02-reopen-an-exported-png-at-its-actual-size.md) — yeniden açılan PNG’nin çözülmüş gerçek ölçüsü.
- [08.02 Apply Palette Lock](../../08-palette-lock/tickets/02-apply-palette-lock.md) — seçili paletle doğrulanmış yerel PNG.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Son PNG'nin ölçüsü, piksel blokları, paleti ve saydamlığı dışa aktarımda kontrol edilir.
- [ ] 32×32 ve tam sayı ölçeklemesiyle hazırlanmış 64×64 teslim dosyaları uygulamada yeniden açılır. PNG’den okunan boyut 1:1 görünümde doğrulanır. Palet kilidi açıkken saydam olmayan pikseller kayıtlı paletle karşılaştırılır.

[Phase Specification](../spec.md)
