# 01 — Approve a New Asset

**What to build:** Onay öncesinde Candidate, proje kayıtlarında onaylı Asset durumuna geçmez. Bu ayrım galeri hazır olduğunda kütüphanede de doğrulanır. İlk onay bir Asset kimliği ve korunmuş ilk Revision üretir.

**Blocked by:**

- [12.01 Preview Candidates at Target Size](../../12-target-size-candidate-review/tickets/01-preview-candidates-at-target-size.md) — adayların hedef ölçüdeki karşılaştırması.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Seçilen aday ilk Revision’ıyla yeni Asset olur; pixel art adayı için hedef ölçüde düzeltilmiş önizleme sonraki düzenlemenin başlangıcıdır.
- [ ] Onaydan önce proje kayıtlarında yalnız Candidate bulunur. Başarılı onayla bir Asset ve ona bağlı ilk Revision oluşur.
- [ ] Başarısız kayıt Asset veya Revision oluşturmaz.

[Phase Specification](../spec.md)
