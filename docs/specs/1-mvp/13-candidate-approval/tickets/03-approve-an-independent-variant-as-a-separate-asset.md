# 03 — Approve an Independent Variant as a Separate Asset

**What to build:** Ayrı poz veya farklı kullanılacak renk varyantı, kaynakla soy ilişkisini koruyarak kendi Asset kimliğini kazanır.

**Blocked by:**

- [13.01 Approve a New Asset](01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [06.03 Generate a Candidate from a Reference](../../06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Poz veya renk varyantının onayı kaynağından türetilmiş ayrı Asset oluşturur.
- [ ] Ayşe dört üretim adayını hedef ölçüde karşılaştırır, şövalyeyi onaylar ve bu Revision’ı referans olarak seçip yeni bir poz üretir. Poz onaylandığında ayrı Asset oluşur ve şövalyenin ilk Revision’ı korunur.

[Phase Specification](../spec.md)
