# 01 — HD Artwork Preparation

**What to build:** HD sanat türünde üretim, saydamlaştırma, temizlik ve teslim boyunca pixel art grid'i, tam sayı blokları ve palet kilidi kendiliğinden uygulanmaz; kaynak ve hedef ölçü ayrı görünür. Seçilen ölçü ve saydamlık teslim PNG’sinde doğrulanır.

**Blocked by:**

- [09.02 Select or Disable a Style Profile](../../09-style-profile/tickets/02-select-or-disable-a-style-profile.md) — seçili profil veya profil kapalıyken üretim.
- [14.02 Adjust the Alpha Threshold from the Preserved Source](../../14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) — eşik öncesi kaynaktan düzeltilmiş saydamlık.
- [16.01 Manual Cleanup](../../16-manual-cleanup/tickets/01-manual-cleanup.md) — silgi ve geri alma ile temizlenmiş aday.
- [18.01 Validate the Exported PNG](../../18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Profil kapalıyken HD karakter üretilip saydamlaştırılır, silgiyle düzeltilir ve seçilen hedef ölçüde şeffaf PNG alınır.
- [ ] Önceki pixel art palet kilidi veya tam sayı blokları görünmez.
- [ ] Kaynak ölçüsü hedef olarak seçildiğinde teslim edilen şeffaf PNG özgün genişlik ve yükseklikte yeniden açılır.

[Phase Specification](../spec.md)
