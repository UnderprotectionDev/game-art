# 01 — Prompt-Based Image Editing

**What to build:** Kullanıcı onaylı görseli yazılı bir istekle AI'a düzenletir; sonuç onaylı revizyonu değiştirmeden yeni aday olur.

**Blocked by:**

- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [06.03 Generate a Candidate from a Reference](../../06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.
- [18.02 Keep Each Export Bound to Its Source Revision](../../18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Onaylı şövalyede kılıcı mavi yap tarifi uygulanır, ayrı Candidate elde edilir.
- [ ] Kullanıcı onay vermedikçe önceki Revision ve teslim PNG'si değişmez.
- [ ] Düzeltme onaylandığında aynı Asset kimliği altında yeni Revision etkinleşir.
- [ ] Gerçek sağlayıcıyla düzenlemenin kanıtı 21.03’ün şövalye senaryosundaki prompt, ayrı aday ve kaynak Revision üzerinden doğrulanır.

[Phase Specification](../spec.md)
