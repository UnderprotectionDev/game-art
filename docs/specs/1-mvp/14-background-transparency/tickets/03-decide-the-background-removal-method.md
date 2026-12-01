# 03 — Decide the Background Removal Method

**What to build:** Arka planın GPT Image ile mi yerel bir araçla mı ayrılacağı (EDIT-005) ve seçilen yolun ince ayrıntıyı koruyan eşik öncesi görsel sağlayıp sağlamadığı (EDIT-026) örnek görsellerle karşılaştırılıp yazılı olarak karara bağlanır.

**Blocked by:**

- [01.04 Record Supported Image Controls](../../../0-ai-access/01-ai-access-validation/tickets/04-record-supported-image-controls.md) — Codex yolunda şeffaf arka plan desteğinin yazılı sonucu.
- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — örnek görselleri projeye alan yerel içe aktarma.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Kılıçlı şövalye (32×32’de kılıç ucu 1–2 piksel), degrade zeminli bir görsel ve yumuşak kenarlı bir iksir her iki yolla işlenir ve çıktılar kaydedilir.
- [ ] Her yolun eşik öncesi görselinde eşik yükseltilip geri çekilir; 32×32 önizleme ve 64×64 teslimde kılıç ucunun geri gelip gelmediği her yol için yazılır.
- [ ] Her yol için AI istek sayısı, bağlantı gereksinimi ve kenarda kalan zemin rengi karşılaştırılır.
- [ ] Yazılı karar seçilen yolu, eşik öncesi kaynağın ne olduğunu ve işlemin çevrimiçi gerekip gerekmediğini içerir; open-decisions belgesindeki EDIT-005 ve EDIT-026 maddeleri karara göre güncellenmek üzere işaretlenir.
- [ ] Karşılaştırma PRD 0’da seçilen erişim yolu ve bağımsız bir yerel prototiple yapılır. İstek sayısı deneyde kaydedilir. 64×64 örnek PNG prototipte yazılıp yeniden okunur.

[Phase Specification](../spec.md)
