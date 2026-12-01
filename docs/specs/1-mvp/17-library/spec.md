# 17 — Library and Generation History

## Problem Statement

Galeride gördüğüm şövalyenin kaynağını ve hangi ayarlarla üretildiğini bulmam gerekiyor.

## Solution

Kullanıcı adayları ve onaylı asset’leri ayrıştırarak galeride bulur, arar, etiketler ve üretim geçmişi ile Lineage bilgilerini inceler. Görsel ve yanındaki sürümlü Generation Record proje klasörüyle taşınır.

## User Stories

1. Oyun geliştiricisi olarak görselle kaydını birlikte taşımak istiyorum. Böylece üretim bilgisine başka konumda erişebilirim.
2. Oyun geliştiricisi olarak adayları onaylılardan ayırmak istiyorum. Böylece hangi görselleri kullanabileceğimi bilebilirim.
3. Oyun geliştiricisi olarak etikete göre aramak istiyorum. Böylece istediğim şövalyeyi bulabilirim.
4. Oyun geliştiricisi olarak kaynak ilişkisini incelemek istiyorum. Böylece adayın hangi çalışmadan türediğini anlayabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

### Store the Image and Generation Record in the Project Folder

Görselin yanında taşınabilir sürümlü JSON Generation Record tutulur; geçici sağlayıcı URL'si nihai yerel kayıt değildir.

Görsel ve yanındaki sürümlü üretim kaydı Finder'da proje klasöründe görünür ve klasörle taşınabilir.

### Browse the Project Gallery

Katalog yeniden açılışta proje dosyalarını ve görünür aday/onay ayrımını sunar; dosyalardan gerektiğinde yeniden kurulabilir.

Yeniden açılan projede adaylar ve onaylı asset’ler ayrı görünür.

### Search, Tag, and Filter Assets

Ayşe onayladığı şövalyeyi proje galerisi içinde arar, etiketler ve etikete göre görünümü daraltır.

Kullanıcı asset'leri arar, etiketler ve etikete göre filtreler.

### Inspect Generation Details and Lineage

Kullanıcı prompt, ayarlar, kullanılan referans ve kaynak görselin ilişkisini inceleyerek yeni çalışmanın nereden geldiğini anlayabilir.

Seçilen asset'in prompt'u, ayarları ve kaynağı görünür.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Proje kapatıp açıldıktan sonra şövalye ve üretim kaydı bulunur; etiketle filtrelenir ve kaynak ilişkisi okunur. Katalog yeniden kurulduğunda dosya ve kayıtlar erişilebilir kalır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `library` ve `storage/catalog` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Yerel dosyalar ve sürümlü JSON esas kayıttır; arama indeksi yeniden oluşturulabilir SQLite kataloğudur. Asset ihtiyaç listesi ve bekleyen iş kuyruğu kütüphane değildir.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/17-library/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Store the Image and Generation Record in the Project Folder](tickets/01-store-the-image-and-generation-record-in-the-project-folder.md)
- [02 — Browse the Project Gallery](tickets/02-browse-the-project-gallery.md)
- [03 — Search, Tag, and Filter Assets](tickets/03-search-tag-and-filter-assets.md)
- [04 — Inspect Generation Details and Lineage](tickets/04-inspect-generation-details-and-lineage.md)
