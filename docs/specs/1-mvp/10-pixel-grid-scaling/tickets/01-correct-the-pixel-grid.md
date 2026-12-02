# 01 — Correct the Pixel Grid

**What to build:** Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** ready-for-agent

- [ ] Kenarları yumuşamış 32×32 hedefli adayda her grid hücresi tek bir renge indirilir ve sonuç 32×32 olarak okunur.
- [ ] Düzeltme yereldir ve çevrimdışı çalışır; Source değişmez.
- [ ] React Strict Mode altında canvas açılıp kapatılır ve yeniden bağlanır. Aynı etkileşim için tek çizim döngüsü çalışır.
- [ ] 32 ve 64 hedeflerinde grid tespitini temiz ve belirsiz gerçek adaylarda dene; belirsiz sonuç otomatik doğrulanmış sayılmaz.
- [ ] Aynı gerçek kaynak 16×16, 32×32, 64×64, 128×128 hedefleri için hazırlanır; yeniden açılan PNG her hedefi tam karşılar. Native provider size alanı gönderilmez.
- [ ] Grid pitch/phase belirsiz ise aday uyarılır; elle grid ölçüsü/kayma ve pad/crop seçimi özgün Source’u değiştirmez.

[Phase Specification](../spec.md)
