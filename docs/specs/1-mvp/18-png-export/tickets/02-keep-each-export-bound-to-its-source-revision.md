# 02 — Keep Each Export Bound to Its Source Revision

**What to build:** Onaylı asset'in yeni Revision'ı önceki oynanabilir PNG'yi otomatik değiştirmez; kullanıcı dışa aktarımı yeniden başlattığında ilgili revizyon teslim edilir.

**Blocked by:**

- [18.01 Validate the Exported PNG](01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [13.02 Approve a Correction as a Revision](../../13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Teslimin kaynak revizyonu bilinir; yeni revizyon teslimi değiştirmez, yeniden teslimi kullanıcı başlatır.
- [ ] Onaylı şövalye düzenlenip yeni revizyon oluşturulduğunda oyundaki teslim PNG’si bayt düzeyinde değişmez; kullanıcı yeniden dışa aktarmayı seçerse güncellenir.

[Phase Specification](../spec.md)
