# 03 — Decide the Background Removal Method

**What to build:** Arka planın GPT Image ile mi yerel bir araçla mı ayrılacağı (EDIT-005) ve seçilen yolun ince ayrıntıyı koruyan eşik öncesi görsel sağlayıp sağlamadığı (EDIT-026) örnek görsellerle karşılaştırılıp yazılı olarak karara bağlanır.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — örnek görselleri projeye alan yerel içe aktarma.

**Status:** ready-for-agent

- [ ] Kılıçlı şövalye (32×32’de kılıç ucu 1–2 piksel), degrade zeminli bir görsel ve yumuşak kenarlı bir iksir her iki yolla işlenir ve çıktılar kaydedilir.
- [ ] Her yolun eşik öncesi görselinde eşik yükseltilip geri çekilir; 32×32 önizleme ve 64×64 teslimde kılıç ucunun geri gelip gelmediği her yol için yazılır.
- [ ] Her yol için AI istek sayısı, bağlantı gereksinimi ve kenarda kalan zemin rengi karşılaştırılır.
- [ ] Yazılı karar seçilen yolu, eşik öncesi kaynağın ne olduğunu ve işlemin çevrimiçi gerekip gerekmediğini içerir; open-decisions belgesindeki EDIT-005 ve EDIT-026 maddeleri karara göre güncellenmek üzere işaretlenir.
- [ ] Karşılaştırma App-server native alfa çıktısı ile yerel arka plan temizleme yöntemi arasında yapılır. İstek sayısı ürün çekirdeği iş günlüğünden kaydedilir. 64×64 ürün çıktısı yazılıp yeniden decode edilir; kaynak ve eşik öncesi görsel korunur.
- [ ] Native alfa decode ve yerel tek nesne temizleme yöntemini opak, saydam ve ayrık ayrıntılı örneklerle karşılaştır; görünür çekirdek ve kılıç ucu korunmasını sınamadan yöntemi kesinleştirme.

[Phase Specification](../spec.md)
