# 02 — Apply Palette Lock

**What to build:** Saydam olmayan renkler için kesin kısıt uygulanır; kaynak ve dönüşüm sonucu ayrıdır, saydamlık korunur.

**Blocked by:**

- [08.01 Save a Palette](01-save-a-palette.md) — projede kayıtlı palet.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kilit açıkken saydam olmayan pikseller seçili paletle sınırlanır.
- [ ] 16 renklik palet yeniden açılışta erişilir; kilit uygulanmış yerel PNG yeniden okunur ve saydam olmayan bütün renklerin seçili palette olduğu doğrulanır. Kilit kapalı örnek PNG’de palet dışı renkler korunur. HD üretimden teslime kadar aynı kontrol 20.01’de yapılır.

[Phase Specification](../spec.md)
