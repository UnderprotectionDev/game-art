# 94 — CLI, MCP, REST, and SDK Access

## Problem Statement

Harici istemciler ve masaüstü aynı projede eşzamanlı iş başlatabilir.

## Solution

CLI, REST, SDK ve MCP üzerinden aynı Rust ürün komutlarıyla üretim ve dışa aktarım tamamlanır. Eşzamanlı isteğin yetkili yürütücüye iletilmesi veya açıklanabilir bir engelle durması ikinci yazanı ve yinelenen AI isteğini önler. HTTP host, SDK paket sınırı ve MCP yerleşimi henüz seçilmemiştir.

## User Stories

1. Oyun geliştiricisi olarak CLI ile üretmek ve dışa aktarmak istiyorum. Böylece yerel ajanla aynı ürün işlemlerini kullanabilirim.
2. Oyun geliştiricisi olarak eşzamanlı isteğin sonucunu görmek istiyorum. Böylece çift yazma ve yinelenen isteği önleyebilirim.
3. Oyun geliştiricisi olarak MCP, REST ve SDK ile teslim almak istiyorum. Böylece aynı davranışı her istemciden kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Sürümlü HTTP/OpenAPI sözleşmesi ile SDK ve MCP aynı ürün komutlarını çağıracaktır. Yeni paketlerin fiziksel dağıtımı ve eşzamanlı istemcilerin mevcut yetkili yürütücüye nasıl ulaşacağı açık karardır.

### Generate and Export through the CLI

Dış ajan yerel CLI ile aynı Rust ürün komutlarından üretim ve dışa aktarımı yürütür; ayrı ürün mantığı oluşturulmaz.

CLI ilk yazma isteğinden itibaren projenin tek yazma sahipliği kuralını uygular. Codex ajanı CLI üzerinden GameArtCraft ile üretim ve dışa aktarım tamamlar.

### Enforce Single-Writer Ownership During Concurrent Access

Masaüstü aynı projede iş yürütürken dış istemci ikinci yazan veya aynı işe yinelenen üretim başlatamaz; mevcut yürütücüye iletme ya da engelleme ilk olarak masaüstü ve CLI süreçleriyle doğrulanır.

Dış istek mevcut yürütücüye iletilir veya veri ve AI isteği oluşturmadan açıklanabilir engelle durur.

### Generate and Export through MCP, REST, and the SDK

Her üç istemciyle aynı ürün komutları üzerinden üretim ve dışa aktarımın tamamlandığı ayrı ayrı sınanır; host ve paket yerleşimi henüz seçilmemiştir.

MCP, REST ve SDK istemcileri aynı ürün komutlarıyla üretim ve dışa aktarım tamamlar.

### Decide External Access Ownership and Host Boundaries

Dış erişimde sahiplik modeli ve HTTP host’u, SDK ve MCP yerleşimi açık karardır (EXP-007). 94.04 bunu iki gerçek süreçle karara bağlar; 94.02 ve 94.03 bu karara bağlıdır.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Masaüstünde çalışan iş varken CLI, REST, SDK ve MCP istemcileri aynı üretim ve dışa aktarım davranışını kullanır. Aynı işi ikinci kez başlatma ve ikinci yazan girişimleri veri/AI isteği çoğalmadan yönlendirilir veya engellenir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: CLI ve çekirdek ürün komutları davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testinde CLI argümanları, çıktıları ve çıkış durumu, sürümlü HTTP/OpenAPI istek ve yanıtları, SDK sonuçları ve MCP araç şemaları aynı üretim ve dışa aktarım örnekleriyle sınanır. Sahiplik çakışmasının her istemcide açıklanabilir olduğu ve sağlayıcıya ikinci istek gitmediği doğrulanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- CLI doğrudan Rust çekirdeğini çağırır. HTTP/OpenAPI host konumu, SDK paket sınırı, MCP adaptörünün yerleşimi ve sahiplik çözümü açık karardır; ayrı ürün mantığı veya oyun motoru eklentisi yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/94-external-access/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Generate and Export through the CLI](tickets/01-generate-and-export-through-the-cli.md)
- [02 — Enforce Single-Writer Ownership During Concurrent Access](tickets/02-enforce-single-writer-ownership-during-concurrent-access.md)
- [03 — Generate and Export through MCP, REST, and the SDK](tickets/03-generate-and-export-through-mcp-rest-and-the-sdk.md)
- [04 — Decide External Access Ownership and Host Boundaries](tickets/04-decide-external-access-ownership-and-host-boundaries.md)
