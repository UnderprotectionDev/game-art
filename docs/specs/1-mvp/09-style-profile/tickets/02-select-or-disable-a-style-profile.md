# 02 — Select or Disable a Style Profile

**What to build:** Üretim başlatılmadan önce stil seçilir veya devre dışı bırakılır. Profilin kapalı olması kayıtlı profili silmez.

**Blocked by:**

- [09.01 Create a Style Profile](01-create-a-style-profile.md) — kaydedilmiş stil kuralları ve referanslar.
- [06.02 Generate Multiple Candidates from Text](../../06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Profil kapalıyken hiçbir profil kuralı veya paleti işe uygulanmaz.
- [ ] Alevli profilinin kuralları, referansı ve paletiyle bir iş; profil kapalıyken aynı projede başka bir iş yürütülür. Kapalı işte profilin hiçbir içeriği kullanılmaz.

[Phase Specification](../spec.md)
