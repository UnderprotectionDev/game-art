# 04 — Desktop Walking Skeleton

**What to build:** Boş depoda, açıldığında uygulama ve çekirdek sürümünü gösteren en küçük masaüstü uygulaması kurulur. Renderer'daki istek oRPC ile MessagePort üzerinden ana süreçten utilityProcess işçisine, oradan napi-rs bağlayıcısıyla Rust çekirdeğine gider ve geri döner. İskelet `verify` komutu, ana CI iş akışının temel işleri ve imzasız paket duman testiyle gelir. Sonraki bütün MVP ticket'ları bunun üzerine kurulur.

**Blocked by:**

- [01.06 Record the MVP Go or No-Go Decision](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md) — MVP’ye başlanmasına izin veren olumlu geçiş kararı.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] Paketlenmiş (imzasız) uygulama açıldığında pencerede çekirdekten oRPC ile dönen uygulama ve çekirdek sürümü görünür.
- [ ] Native eklenti ASAR arşivinin dışından yüklenir; renderer'da Node erişimi yoktur ve preload yalnız port aktarımını sunar.
- [ ] İşçi süreci zorla sonlandırıldığında ana süreç işçiyi yeniden başlatır ve sonraki sürüm isteği başarılı döner.
- [ ] `verify` komutu dosya değiştirmeden biçim, lint, tip ve hızlı test sonuçlarını bildirir; biçimi bozuk bir dosyada başarısız olur.
- [ ] Ana CI her PR’da frozen lockfile kurulumu, TypeScript ve Rust kalite kontrolleri ile testleri çalıştırır. Paket duman testi native bağımlılık, Electron, paketleme veya süreç köprüsü değiştiğinde ve yayın öncesinde çalışır. Zorunlu bir kontrol başarısızsa birleşim kontrolü de başarısız olur.

[Phase Specification](../spec.md)
