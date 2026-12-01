# 01 — Character and Pose Reference Experiment

**What to build:** Seçilen yolla karakter ve poz görselleri aynı istekte ayrı girdiler olarak denenir; gönderilen girdiler ile şövalyenin ayırt edici özelliklerinin ve istenen pozun korunup korunmadığı kaydedilir. Sonuç MVP geçişini belirlemez, MVP 2 referans davranışını besler.

**Blocked by:**

- [01.01 Select a Programmatic Interface and Generate a PNG from Text](../../01-ai-access-validation/tickets/01-select-a-programmatic-interface-and-generate-a-png-from-text.md) — Mac’te gerçek PNG üreten seçilmiş programatik erişim yolu.

**Status:** ready-for-agent

- [ ] Karakter ve poz aynı istekte ayrı girdiler olarak denenir. Gerçek girdi listesi ve varsa sonuç görseli kaydedilir. İkinci girdi reddedilir veya çıktı alınamazsa hata ve sınanamayan ölçütler yazılır.
- [ ] Girdi kabulü, karakter kimliğinin korunması ve pozun uygulanması ayrı gözlemler olarak değerlendirilir.
- [ ] Sonuç olumsuz veya belirsizse MVP 2 için tek görsel yedeği korunur. MVP geçiş koşulları değişmez.

[Phase Specification](../spec.md)
