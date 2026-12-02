# 04 — Stop Submissions at the Usage Limit

**What to build:** ChatGPT plan limiti dolduğunda gönderim durur; alınmış PNG'ler kullanılabilir ve varsa limit sıfırlanma zamanı gösterilir.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** ready-for-agent

- [ ] Plan limiti dolunca biten adaylar korunur, otomatik deneme durur ve varsa sıfırlanma zamanı gösterilir.
- [ ] Sahte sağlayıcı limit döndürdüğünde yeni istek gönderilmez.
- [ ] account/rateLimits/read ve account/rateLimits/updated sahte sağlayıcıda reset zamanı olan/olmayan cevaplarla sınanır. İkincisinde yalnız limit mesajı, uydurma zaman yok; blok sırasında sıfır gönderim, doğrulanmış açılma sonrası kullanıcı onayıyla devam.

[Phase Specification](../spec.md)
