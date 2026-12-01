# 06 — AI Candidate Generation

## Problem Statement

Tarifimi oyunda kullanacağım ölçüyle verebilmem ve sağlayıcının gerçekten sunduğu seçenekleri bilmem gerekiyor.

## Solution

Kullanıcı doğrulanmış üretim seçenekleriyle metinden veya referanstan karakter, yaratık, NPC, obje ve eşya adayları üretir; sanat türü, Target Size ve kaynak ölçüsü ayrı tutulur.

## User Stories

1. Oyun geliştiricisi olarak desteklenen seçenekleri görmek istiyorum. Böylece uygulanabilir bir istek hazırlayabilirim.
2. Oyun geliştiricisi olarak metinden dört aday almak istiyorum. Böylece alternatifleri karşılaştırabilirim.
3. Oyun geliştiricisi olarak onaylı şövalyeyi referans vermek istiyorum. Böylece yeni pozu ayrı aday olarak inceleyebilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Referansla üretimi bu fazda sınamak için örnek projede kayıtlı onaylı bir şövalye Revision’ı kullanılır. Kullanıcının dört yeni adaydan şövalyeyi seçip onaylaması ve kendi onayladığı Revision ile yeni poz üretmesi, aday onayı fazında uçtan uca sınanır.

### List Supported Generation Controls

PRD 0'da yazılı kaydedilen kontroller ve oturumda doğrulanabilen yetenekler sunulur; desteklenmeyen kontrol kullanılabilir gibi gösterilmez.

Oturumda desteklenen üretim seçenekleri PRD 0 kaydına dayanarak listelenir.

### Generate Multiple Candidates from Text

Ayşe şövalye, sandık veya iksir tarif eder; pixel art/HD seçimi, hedef ölçü ve aday sayısı Generation Job girdilerine ayrıştırılır.

Tarif, hedef ölçü, grid ve sanat türüyle istenen aday sayısı karşılanır; dört aday ayrı sağlayıcı istekleriyle üretilebilir.

### Generate a Candidate from a Reference

Onaylı şövalye görseli referans olarak seçilir, poz tarifi verilir; yeni sonuç bağımsız aday kimliğiyle incelenir ve önceki görsel değişmez.

Onaylı görsel referans verilerek aynı karakter farklı pozda aday olarak üretilir.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Ayşe 32×32 hedefiyle dört aday ve daha sonra onaylı şövalye referansıyla yeni poz üretir; her sonuç aday olarak ayrıdır, sağlayıcının kaynak çözünürlüğüne zorlanmaz ve açık yetenek kontrolü kullanılır.
- Her adayın Source’u ve üretimi açıklayan sürümlü Generation Record proje klasöründe saklanır. Kayıttan prompt, ayarlar, kullanılan referans ve Generation Attempt bulunabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Doğrudan 32×32 GPT Image üretimi vaat edilmez; piksel doğruluğu yerel araçlarla sağlanır. Kalite, maske, ara görsel ve çoklu referansın MVP 2 kapsamı ayrı koşullara bağlıdır.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/06-generation/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — List Supported Generation Controls](tickets/01-list-supported-generation-controls.md)
- [02 — Generate Multiple Candidates from Text](tickets/02-generate-multiple-candidates-from-text.md)
- [03 — Generate a Candidate from a Reference](tickets/03-generate-a-candidate-from-a-reference.md)
