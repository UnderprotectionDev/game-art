# 01 — Correct the Pixel Grid

**What to build:** Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kenarları yumuşamış 32×32 hedefli adayda her grid hücresi tek bir renge indirilir ve sonuç 32×32 olarak okunur.
- [ ] Düzeltme yereldir ve çevrimdışı çalışır; Source değişmez.
- [ ] React Strict Mode altında canvas açılıp kapatılır ve yeniden bağlanır. Aynı etkileşim için tek çizim döngüsü çalışır.

[Phase Specification](../spec.md)
