# 35 — UI Kits and State Images

## Problem Statement

Panel ve düğme durumları farklı zamanlarda hazır olabilir.

## Solution

Kullanıcı yazısız panel ve istenen düğme durumlarıyla oyun arayüzü hazırlar. Her durum ayrı onaylanır, eksik durum görünür ve yalnız o görsel tamamlanabilir.

## User Stories

1. Oyun geliştiricisi olarak yazısız UI kit üretmek istiyorum. Böylece oyunun metnini bağımsız yerleştirebilirim.
2. Oyun geliştiricisi olarak durumları ayrı onaylamak istiyorum. Böylece yalnız eksik görseli tamamlayabilirim.

## Implementation Decisions

Bu özellik MVP 2’nin 4. teslim dilimindedir.

### Generate a Text-Free UI Kit

Panelde yazı ve harf kalıntısı olmadan görsel hazırlanır ki motor aynı PNG üzerinde farklı başlık kullanabilsin.

Panel yazı kalıntısı olmadan hazırlanır; düğme, çerçeve ve diğer arayüz görselleri üretilir.

Çözünürlük seçimi: varsayılan **Detailed** kare parçaları 96 × 96 px, düğmeyi 120 × 40 px; **Compact** 48 × 48 px ve 72 × 24 px hazırlar. Sonraki düğme durumları onaylı Ready görselinin boyutunu izler.

### Approve Each State Image Separately

Bir parça onaylandığında aynı üretimin diğer adayları erişilebilir kalır ve bekleyen inceleme sayacından çıkar. Diğer parçalara ait adayların sayısı değişmez.

Hazır, beklemede ve kullanılamaz görselleri ayrı durumlar olarak ele alınır. İki onay diğer durumun tamamlanmış sayılmasına yol açmaz.

Her durum ayrı onaylanır; eksik durum görünür ve yalnız o üretilir.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Envanter paneli yazısız üretilir; büyü düğmesinin hazır ve beklemede onayından sonra kullanılamaz durumu eksik görünür ve sadece bu görsel tamamlanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `ui_kits` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: Gerçek Codex üretiminde panelde harf kalıntısı aranır. Durumların ayrı onayı ve eksik durum göstergesi projede denetlenir. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Panel içinde sabit başlık yoktur. Gerçek 9-slice ve Godot Theme teslimi kendi özelliklerine aittir; oyun arayüzü kodlanmaz.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

30 Aralık 2026’da ürün sahibi bu spec için 34.02 kabulünü bekleme koşulunu kaldırdı.

- [Product Requirements](../../../prd/mvp-02-godot-game-assets.md)

### Local Tickets

- [01 — Generate a Text-Free UI Kit](tickets/01-generate-a-text-free-ui-kit.md)
- [02 — Approve Each State Image Separately](tickets/02-approve-each-state-image-separately.md)
