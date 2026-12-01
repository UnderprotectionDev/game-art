# 01 — Preview Candidates at Target Size

**What to build:** Dört adayın büyük özgün görseli yanında hedef ölçüdeki otomatik düzeltme gösterilir. Kılıç ucu gibi ayrıntılar seçime esas olur.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [10.01 Correct the Pixel Grid](../../10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md) — hedef grid’e oturtulmuş pikseller.
- [11.01 View at 1:1 While Editing](../../11-real-size-view/tickets/01-view-at-1-1-while-editing.md) — gerçek piksel ölçüsünde önizleme.
- [12.03 Evaluate Grid Detection on Sample Candidates](03-evaluate-grid-detection-on-sample-candidates.md) — otomatik tespitin doğruluğu ve önizleme güvenilirliği kararı.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

**Scope condition:** [12.03 kararı](03-evaluate-grid-detection-on-sample-candidates.md) otomatik tespiti yeterince güvenilir bulursa önizleme varsayılan olarak otomatik düzeltmeyi kullanır; bulmazsa ilgili adaylar belirsiz işaretlenir ve elle ayar yolu öne çıkar.

- [ ] Her aday özgün, hedef ölçülü 1:1 ve büyütülmüş hâliyle yeni AI işi açmadan gösterilir.
- [ ] Kılıç ucunun 32×32’de kaybolduğu aday önizlemede ayırt edilir.
- [ ] İncelenen adayın hedef ölçüdeki düzeltmesi seçili adayla eşleşir.

[Phase Specification](../spec.md)
