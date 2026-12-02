# 03 — Generate a Candidate from a Reference

**What to build:** Onaylı şövalye görseli referans olarak seçilir, poz tarifi verilir; yeni sonuç bağımsız aday kimliğiyle incelenir ve önceki görsel değişmez.

**Blocked by:**

- [06.01 List Supported Generation Controls](01-list-supported-generation-controls.md) — oturum için sunulabilen üretim kontrolleri.
- [05.01 Track Queue and Candidate Slot Progress](../../05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.

**Status:** ready-for-agent

- [ ] Örnek projedeki önceden kayıtlı, onaylı şövalye Revision’ı referans verilerek aynı karakter farklı pozda aday olarak üretilir.
- [ ] Referansla üretilen adayın Generation Record’u kullanılan referans Asset’ini ve Revision’ını gösterir; referans Revision değişmez.
- [ ] Ayrı referans dosyasının hash’i, gerçek gönderilen referans ve yeni kaydın Source kimliği karşılaştırılır.

[Phase Specification](../spec.md)
