# 03 — Verify Image Tool Availability

**What to build:** Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

**Blocked by:**

- [03.01 Diagnose Installation, Version, and Session Issues](01-diagnose-installation-version-and-session-issues.md) — paketlenmiş masaüstü uygulaması ve Codex tanılama sonucu.

**Status:** ready-for-agent

- [ ] Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır; araç yoksa üretim kullanılabilir gösterilmez.
- [ ] Sorgulanamıyorsa ekran "hazır" demez; kullanıcı aracın ilk üretimle doğrulanacağını görür. İlk işin sonucunun bağlantı durumunu güncellemesi 05.01’de sınanır.
- [ ] Genel capability true iken araç turn içinde devre dışı kalırsa ilk iş başarısız, bağlantı durumu doğru ve PNG yok olarak gösterilir.

[Phase Specification](../spec.md)
