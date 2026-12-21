# 39 · External Access States

Ortak: [DS](../design-system.md) · [Shell](../mvp-01-single-image-production/00-shared-shell.md) · [Jobs](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [Durumlar](../mvp-01-single-image-production/10-shared-dialogs-and-states.md). CLI, MCP, REST ve SDK aynı ürün komutlarına ulaşır; bu sayfa dış isteğin masaüstündeki sonucunu gösterir.

**Yüzey sınırı:** 39.1 ayrı bir dış erişim ekranı değildir; artboard’lar [Shared Shell](../mvp-01-single-image-production/00-shared-shell.md), [Jobs](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) ve [Shared Dialogs & States](../mvp-01-single-image-production/10-shared-dialogs-and-states.md) örnekleridir. Host yerleşimi ve varsa kullanıcıya açılacak kontrol yüzeyi 94.04 kararına bağlıdır.

**Paper çizim durumu (21 Aralık 2026):** [39 · External Access States](https://app.paper.design/file/01MABXXB17Y6KYJ65HY36KXXMV/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 39.1 · External request ownership | Korunan iş, yönlendirme veya açıklamalı engel |

## 39.1 · External request ownership

**Artboard’lar**

- [ ] `39.1 · Shared States · Existing job retained during a second write request · 1440`
- [ ] `39.1 · Shared States · Explained write block or authoritative route outcome · 1440`

### İçerik ve eylemler

Masaüstü üretimi sürerken ilgili iş ve mevcut yazma sahibi bağlamını koru. Dış istek mevcut yetkili yürütücüye iletilir veya ikinci yazan/veri değişikliği/AI gönderimi oluşmadan açıklanabilir engelle durur. Yönlendirme ve engelleme çalışma biçimi 94.04 kararıyla belirlenir; host ve paket yerleşimi teknik karardır.

### Durumlar

Devam eden iş, işlem sonucu ya da açıklamalı engel. Dört istemcinin aynı çekirdek davranışı ayrı ürün kabulünde sınanır.

**İlgili ticket’lar** [94.01](../../../specs/mvp-05-automation-and-delivery/94-external-access/tickets/01-generate-and-export-through-the-cli.md) · [94.02](../../../specs/mvp-05-automation-and-delivery/94-external-access/tickets/02-enforce-single-writer-ownership-during-concurrent-access.md) · [94.03](../../../specs/mvp-05-automation-and-delivery/94-external-access/tickets/03-generate-and-export-through-mcp-rest-and-the-sdk.md) · [94.04](../../../specs/mvp-05-automation-and-delivery/94-external-access/tickets/04-decide-external-access-ownership-and-host-boundaries.md)

**Spec** [94](../../../specs/mvp-05-automation-and-delivery/94-external-access/spec.md)
