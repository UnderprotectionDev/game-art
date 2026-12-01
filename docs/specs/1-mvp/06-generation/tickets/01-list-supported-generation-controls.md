# 01 — List Supported Generation Controls

**What to build:** PRD 0'da yazılı kaydedilen kontroller ve oturumda doğrulanabilen yetenekler sunulur; desteklenmeyen kontrol kullanılabilir gibi gösterilmez.

**Blocked by:**

- [01.04 Record Supported Image Controls](../../../0-ai-access/01-ai-access-validation/tickets/04-record-supported-image-controls.md) — deneyde kaydedilen kontrol bazında destek sonuçları.
- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Oturumda desteklenen üretim seçenekleri PRD 0 kaydına dayanarak listelenir.
- [ ] PRD 0’da desteklenmeyen veya belirsiz kalan kontroller seçilebilir gösterilmez.
- [ ] Hedef ölçü sağlayıcının çıktı çözünürlüğünden bağımsız seçilir; 32×32 hedef doğrudan üretilmez, adaydan yerel olarak hazırlanır.

[Phase Specification](../spec.md)
