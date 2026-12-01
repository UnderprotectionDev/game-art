# 02 — Approve a Correction as a Revision

**What to build:** Mevcut kimliğe ait düzeltme adayı onaylanınca yeni değişmez Revision etkinleşir; başarısız kayıt veya onay bekleyen aday etkin durumu değiştirmez.

**Blocked by:**

- [13.01 Approve a New Asset](01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — onaylı kaynaktan açılan adayın yerel grid düzeltmesi.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Mevcut asset için hazırlanan adayın onayı aynı Asset'e yeni revizyon ekler, öncekini değiştirmez.
- [ ] Yeni şövalye onayı ilk Revision’ı oluşturur. İlk onaydan sonra bu Revision’dan açılan yerel düzeltme adayında grid düzeltilir. Bu ikinci aday onaylandığında aynı Asset’e yeni Revision eklenir. Başarısız kayıt ve onaysız değişiklik aktif revizyonu veya kaynakları değiştirmez.

[Phase Specification](../spec.md)
