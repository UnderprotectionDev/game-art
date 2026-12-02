# 20 — HD Artwork Preparation

## Problem Statement

HD çizim önceki pixel art ayarlarını devraldığında görünümü bozulabilir.

## Solution

HD sanat türünde üretim, saydamlaştırma, temizlik ve teslim boyunca pixel art grid'i, tam sayı blokları ve palet kilidi kendiliğinden uygulanmaz; kaynak ve hedef ölçü ayrı görünür. Seçilen ölçü ve saydamlık teslim PNG’sinde doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak profilsiz HD görsel hazırlamak istiyorum. Böylece grid ve palet zorlamasını önleyebilirim.
2. Oyun geliştiricisi olarak hedef ölçüde şeffaf PNG almak istiyorum. Böylece çizimi oyunda doğrulayabilirim.

## Implementation Decisions

Sanat türü, kaynak çözünürlüğü ve Target Size ayrı tutulur. HD işine pixel art tercihleri ancak kullanıcı seçerse uygulanır.

### Uygulama kuralları

Kesin HD Target Size, Source ölçüsü ayrı kalacak şekilde oran korumalı yerel örnekleme (contain şeffaf padding veya açık cover crop; otomatik germe yok) ile elde edilir. 2K ve 4K teslim desteklenecek, native 2K/4K vaat edilmez. HD’ye pixel-grid/binary alpha/palet zorlanmaz. MVP’nin HD teslimi klasik yerel yeniden örnekleme ile tamamlanır; öğrenilmiş super-resolution zorunlu MVP bağımlılığı değildir. Tahmini yeni detay üreten ücretsiz yerel SR ve kaynak-sadakati düzeltmesi MVP 2, 59 kapsamında seçenek olarak doğrulanır.

## Testing Decisions

Profil kapalıyken üretimden silgi ve şeffaf PNG teslimine kadar aynı HD çizim izlenir.

- Profil kapalıyken HD karakter üretilip saydamlaştırılır, silgiyle düzeltilir ve seçilen hedef ölçüde şeffaf PNG alınır; önceki pixel art palet kilidi veya tam sayı blokları görünmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation`, `editing` ve `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı; Faz 10’un RGBA fixture’ları.

## Out of Scope

- HD yeni GPT Image modeli değildir. Aynı üretim ve onay yaşam döngüsü kullanılır; teknik pixel art zorlamaları ancak açık seçimle uygulanır.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/20-hd-art/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)

### Local Tickets

- [01 — HD Artwork Preparation](tickets/01-hd-artwork-preparation.md)
