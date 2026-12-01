# 02 — Adjust the Alpha Threshold from the Preserved Source

**What to build:** Eşik her değiştiğinde korunmuş eşik öncesi yerel görselden hesaplanır; kesilmiş ince kılıç ucunu geri görmek için AI'ya yeniden başvurulmaz.

**Blocked by:**

- [14.01 Remove the Background](01-remove-the-background.md) — arka plandan ayrılmış aday.
- [13.02 Approve a Correction as a Revision](../../13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.
- [14.03 Decide the Background Removal Method](03-decide-the-background-removal-method.md) — eşik öncesi kaynağın ne olduğunu belirleyen karar.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

**Scope condition:** [14.03 kararı](03-decide-the-background-removal-method.md) otomatik ayırma yöntemini ve eşik öncesi görselin kaynağını belirler. AI ile otomatik ayırma seçilirse yalnız bu adım bağlantı gerektirir. Düz renkli zeminin chroma-key temizliği ve korunmuş yerel görselden eşik hesabı her iki durumda da çevrimdışı çalışır.

- [ ] Eşik geri çekildiğinde kaybolan ince ayrıntı yeni üretim işi açmadan geri gelir.
- [ ] Şövalyenin ince kılıç ucu eşik artırıldığında kaybolur, azaltıldığında eşik öncesi kaynaktan geri gelir; sonuç hedef ölçüde önizlenir ve ikinci AI işi oluşmaz.
- [ ] Kılıç ucunu koruyan düzeltme onaylandığında aynı şövalye Asset’ine yeni Revision eklenir ve önceki Revision yeniden açılabilir.
- [ ] Ağ ve oturum kapalıyken aynı yerel kaynak üzerinde eşiği yükseltip geri çekmek kılıç ucunu geri getirir. İş günlüğünde yeni AI gönderimi oluşmaz.

[Phase Specification](../spec.md)
