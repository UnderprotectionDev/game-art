# 02 — Reopen an Exported PNG at Its Actual Size

**What to build:** Son PNG tekrar decode edilerek dosyadaki gerçek ölçü okunur; yalnız arayüzde seçilen hedef değerin gösterilmesi yeterli değildir.

**Blocked by:**

- [11.01 View at 1:1 While Editing](01-view-at-1-1-while-editing.md) — gerçek piksel ölçüsünde önizleme.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kabul örnekleri olarak kullanılan 32×32 ve 64×64 PNG dosyaları yeniden açılır ve gerçek ölçüleri gösterilir.
- [ ] Yakınlaştırmadan 1:1’e dönen kullanıcı kaynak ve hedef ölçüleri ayrı görür.

[Phase Specification](../spec.md)
