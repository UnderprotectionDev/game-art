# 01 — Single PNG Import

**What to build:** Kullanıcı harici bir PNG'yi yerel düzenleme için projeye alır; özgün dosyaya dokunulmaz ve içe alınan kaynak dış dosya taşınsa da projede kalır.

**Blocked by:**

- [04.01 Create a Project in a Selected Folder](../../04-projects/tickets/01-create-a-project-in-a-selected-folder.md) — yazma sahipliğiyle açılan yerel proje ve proje dosyaları.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — içe alınan Source’un yeniden açılmış projede okunması.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Harici PNG çevrimdışı projeye alınır.
- [ ] Dış dosya taşındıktan sonra proje yeniden açılır. İçe alınan PNG değişmez Source olarak okunur ve ona bağlı Candidate onay bekler.

[Phase Specification](../spec.md)
