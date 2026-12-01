# 02 — Sign In with ChatGPT

**What to build:** Giriş kullanıcı tarafından kendi ChatGPT hesabıyla başlatılır; bağlantı için yeni bir GameArtCraft hesabı veya API anahtarı istenmez.

**Blocked by:**

- [03.01 Diagnose Installation, Version, and Session Issues](01-diagnose-installation-version-and-session-issues.md) — paketlenmiş masaüstü uygulaması ve Codex tanılama sonucu.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Oturum yoksa kullanıcı tarayıcıdan ChatGPT hesabıyla Codex oturumu açar.
- [ ] Giriş sonrasında oturumun API anahtarıyla değil ChatGPT hesabıyla açık olduğu gösterilir; API anahtarlı oturumda kullanıcı ne yapacağını söyleyen mesaj görür.
- [ ] Gerçek Mac’te giriş akışı denenir ve kullanıcı doğru ChatGPT oturumuna ulaşır.

[Phase Specification](../spec.md)
