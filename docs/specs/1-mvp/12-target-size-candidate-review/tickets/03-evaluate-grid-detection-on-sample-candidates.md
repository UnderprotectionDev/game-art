# 03 — Evaluate Grid Detection on Sample Candidates

**What to build:** Codex yolundan gelen GPT Image adaylarında otomatik grid tespitinin doğru piksel ölçüsünü bulup bulmadığı, yumuşak kenarlı adaylarda önizlemenin güvenilirliği ve belirsiz tespitin işaretlenme ölçütü (EDIT-008, GEN-026) örnek adaylarla karara bağlanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — gerçek Codex yolundan gelen örnek adaylar.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — otomatik grid düzeltmesi.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Codex yolundan gelen en az 4 adaylık örnek sette otomatik tespitin bulduğu piksel ölçüsü ve kayma, elle belirlenen doğru değerlerle karşılaştırılıp kaydedilir.
- [ ] Yumuşak kenarlı adaylarda hedef ölçü önizlemesinin güvenilirliği değerlendirilir; 4 adayın önizlemesinin yeni AI işi açmadan hazırlandığı doğrulanır.
- [ ] Belirsiz tespitin işaretlenme ölçütü ve elle girilen piksel ölçüsüyle önizlemenin yenilenmesi örnek adaylarla sınanır; sonuç yazılı karar olarak kaydedilir ve açık kararlar belgesindeki madde güncellenmek üzere işaretlenir.

[Phase Specification](../spec.md)
