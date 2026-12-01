# 01 — Track Queue and Candidate Slot Progress

**What to build:** Generation Job başlatılırken istenen aday sayısına göre Candidate Slot oluşturulur, her slotun ilerlemesi diğerlerinden bağımsızdır.

**Blocked by:**

- [04.02 Enforce Single-Writer Ownership](../../04-projects/tickets/02-enforce-single-writer-ownership.md) — tek yazma sahipliği ve güvenli devir.
- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kalıcı iş kimliği, ilerleme ve aday sıraları görünür; aynı istek kimliği yalnız bir iş oluşturur.
- [ ] İlk süreçte bir aday sırası için istek sürerken ikinci süreç aynı projede yazmayı dener. İş günlüğü ve sağlayıcının aldığı istekler karşılaştırılır. İkinci süreç yeni bir deneme veya ikinci bir AI isteği oluşturamaz.
- [ ] Araç durumu önceden sorgulanamıyorsa sahte sağlayıcıyla ilk işin başarı ve araç hatası sonuçları denenir. Bağlantı ekranı sonucu yansıtır. Gerçek sağlayıcıyla aynı davranış 06.02’de doğrulanır.

[Phase Specification](../spec.md)
