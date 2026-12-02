# 02 — Enforce Single-Writer Ownership

**What to build:** Yeni bir süreç yazma yetkisi alamadığında kayıt, revizyon ya da sağlayıcı işi oluşturmadan açıklanabilir şekilde durur; çökmeden sonraki güvenli sahiplik devri sınanır.

**Blocked by:**

- [04.01 Create a Project in a Selected Folder](01-create-a-project-in-a-selected-folder.md) — yazma sahipliğiyle açılan yerel proje ve proje dosyaları.

**Status:** ready-for-agent

- [ ] İkinci yazan süreç yazma izni alamaz, mevcut veri bozulmaz ve engel kullanıcıya açıklanır.
- [ ] İki gerçek süreçle sınanır. İlk sahip güvenle bıraktığında veya çöktüğünde yeni süreç yazma sahipliğini alabilir.

[Phase Specification](../spec.md)
