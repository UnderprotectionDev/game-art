# 03 — Verify Image Tool Availability

**What to build:** Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

**Blocked by:**

- [03.01 Diagnose Installation, Version, and Session Issues](01-diagnose-installation-version-and-session-issues.md) — paketlenmiş masaüstü uygulaması ve Codex tanılama sonucu.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır; araç yoksa üretim kullanılabilir gösterilmez.
- [ ] Sorgulanamıyorsa ekran "hazır" demez; kullanıcı aracın ilk üretimle doğrulanacağını görür. İlk işin sonucunun bağlantı durumunu güncellemesi 05.01’de sınanır.

[Phase Specification](../spec.md)
