# 09 — Optional Style Profile

## Problem Statement

Bir üretimde kullandığım stil kurallarının sonraki her işe istemeden taşınması görsel yönü bozabilir.

## Solution

Kullanıcı yazılı kurallar, isteğe bağlı palet ve görsel referansları bir Style Profile olarak saklar; her üretimde seçebilir veya kapatabilir.

## User Stories

1. Oyun geliştiricisi olarak kuralları palet ve referansla saklamak istiyorum. Böylece aynı stili tekrar seçebilirim.
2. Oyun geliştiricisi olarak profili iş için kapatmak istiyorum. Böylece bağımsız bir görsel üretebilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

### Create a Style Profile

Alevli gibi bir profil proje sanat yönünün yazılı kurallarını ve seçili görsellerini taşır; paletle ilişkisi isteğe bağlıdır.

Kurallar, palet seçimi ve referanslar bir adla saklanır.

### Select or Disable a Style Profile

Üretim başlatılmadan önce stil seçilir veya devre dışı bırakılır. Profilin kapalı olması kayıtlı profili silmez.

Profil kapalıyken hiçbir profil kuralı veya paleti işe uygulanmaz.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Alevli profilinin kuralları, referansı ve paletiyle bir iş; profil kapalıyken aynı projede başka bir iş yürütülür. Kapalı işte profilin hiçbir içeriği kullanılmaz.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `styles` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Stil zorunlu değildir; model eğitimi ya da hazır tema şablonu değildir. Çoklu profil ve temaya varsayılan atama MVP 2'dedir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/09-style-profile/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Create a Style Profile](tickets/01-create-a-style-profile.md)
- [02 — Select or Disable a Style Profile](tickets/02-select-or-disable-a-style-profile.md)
