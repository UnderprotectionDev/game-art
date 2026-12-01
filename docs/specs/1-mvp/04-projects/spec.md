# 04 — Projects and Project Folders

## Problem Statement

Projeyi taşıdığımda dosyaları bulabilmem ve iki sürecin aynı veriyi bozmasını önleyebilmem gerekiyor.

## Solution

Kullanıcı bir projeyi kendi seçtiği klasörde gerçek dosyalarla oluşturur, açar ve yeniden açar; aynı projeye yalnız tek yürütme sahibi yazar.

## User Stories

1. Oyun geliştiricisi olarak proje klasörünü seçmek istiyorum. Böylece dosyalarımı kendi diskimde bulabilirim.
2. Oyun geliştiricisi olarak yazma sahipliğini görmek istiyorum. Böylece eşzamanlı değişiklikten korunabilirim.
3. Oyun geliştiricisi olarak projeyi tekrar açmak istiyorum. Böylece kaldığım içerikten çalışabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Kalıcılıkta manifest, görseller ve sürümlü JSON proje dosyalarında tutulur. Proje kataloğu ve kalıcı iş günlüğü ayrı SQLite dosyalarıdır; veri sahipliği ve şema geçişlerinde Rust çekirdeği yetkilidir. Proje klasörü başka cihaza taşındığında cihazdaki eski bekleyen işler yeniden başlatılmaz.

### Create a Project in a Selected Folder

Kullanıcı örneğin ~/Games/Ormanci/art/ klasörünü seçebilir; ilk manifest ve proje dosyaları, seçilen klasör için yazma sahipliği alındıktan sonra oluşturulur.

Proje, yapısı bozulmadan mevcut veya yeni seçilen klasörde oluşur.

### Enforce Single-Writer Ownership

Yeni bir süreç yazma yetkisi alamadığında kayıt, revizyon ya da sağlayıcı işi oluşturmadan açıklanabilir şekilde durur; çökmeden sonraki güvenli sahiplik devri sınanır.

İkinci yazan süreç yazma izni alamaz, mevcut veri bozulmaz ve engel kullanıcıya açıklanır.

### Close and Reopen a Project

Proje kimliği, klasördeki gerçek dosyalar ve üretim kayıtlarıyla yeniden kurulur; yeniden oluşturulabilir katalog veri kaynağının yerine geçmez.

Kapatılıp yeniden açılan projede manifest ve mevcut dosyalar erişilebilir kalır. Dolu proje sınamasında önceden kaydedilmiş görseller ve kayıtlar kullanılır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Mevcut klasörde proje oluşturulur, kapatılıp açılır; görseller ve kayıtlar korunur. İki ayrı süreçte ikinci yazan engellenir, ilk sahibin güvenli biçimde bırakması veya çökmesi sonrasında sahiplik yeniden alınabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `projects` ve `storage/project_files` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: 03.04 iskeleti; proje klasörü fixture’ları bu fazda kurulur.

## Out of Scope

- Proje ayrı bir Workspace nesnesi değildir. Dosyalar Mac'te kalır, ayrı bulut senkronizasyonu yoktur; sahiplik mekanizması gerçek süreç deneyleriyle seçilir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/04-projects/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Create a Project in a Selected Folder](tickets/01-create-a-project-in-a-selected-folder.md)
- [02 — Enforce Single-Writer Ownership](tickets/02-enforce-single-writer-ownership.md)
- [03 — Close and Reopen a Project](tickets/03-close-and-reopen-a-project.md)
