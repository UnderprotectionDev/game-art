# 83 — Visual Workflow Editor

## Problem Statement

Adımların sırasını ve kısa formda nelerin değişebileceğini birlikte belirlemem gerekiyor.

## Solution

Kullanıcı adımları düğüm editöründe kurup çalıştırır ve kaydederken kısa formda değişecek girdileri ve teslimi seçer.

## User Stories

1. Oyun geliştiricisi olarak akışı düğümlerle çalıştırmak istiyorum. Böylece üretim sırasını sınayabilirim.
2. Oyun geliştiricisi olarak girdi ve teslimi seçmek istiyorum. Böylece aynı reçeteyi ikinci karakterle kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Build and Run a Node-Based Workflow

Kullanıcı üretme, temizleme ve paketleme adımlarını görsel akış olarak düzenler; çalıştırma ve bağımlılık davranışı aynı ürün çekirdeğinde kalır.

Üretme, temizleme ve paketleme adımları düğümlerle kurulup çalışır.

### Choose Editable Inputs and the Deliverable

Çalışan saldırı zincirini kaydederken karakter değiştirilebilir girdi, saldırı sheet'i teslim olarak seçilir. Yeni kullanım kısa formdan yürütülür.

Kaydedilen reçetenin kısa formunda seçilen girdi ve teslim görünür.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Kullanıcı saldırı üretme, temizleme ve paketleme düğümlerini kurup çalıştırır; karakteri değiştirilebilir alan, saldırı sheet'ini teslim olarak kaydeder. Sıra değişikliği editörden yapılır.
- Kaydedilen saldırı reçetesi kısa formda goblin seçilerek çalıştırılır. Goblinin sheet’i ayrı teslim edilir. Şövalyenin önceki teslimi ve kayıtlı Recipe korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `recipes` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Project Canvas değildir. Düğüm arayüzü React Flow yönündedir fakat bağımlılık ve iş davranışı tek Rust çekirdeğindedir. Dış ajan skill paketi yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/83-node-editor/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Build and Run a Node-Based Workflow](tickets/01-build-and-run-a-node-based-workflow.md)
- [02 — Choose Editable Inputs and the Deliverable](tickets/02-choose-editable-inputs-and-the-deliverable.md)
