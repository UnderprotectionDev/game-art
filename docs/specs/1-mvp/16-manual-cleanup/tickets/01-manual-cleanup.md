# 01 — Manual Cleanup

**What to build:** Kullanıcı silgiyle kalıntıları temizler ve adımlarını geri alabilir.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.
- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kullanıcı bir PNG'deki istenmeyen kenar kalıntısını siler, son hareketi geri alır ve yeni AI işi oluşmadığını, Source ile onaylı Revision'ın değişmediğini görür.
- [ ] Geri alma son silme hareketindeki RGBA değerlerini geri getirir.

[Phase Specification](../spec.md)
