# CLI, MCP, REST ve SDK Erişimi

CLI, REST, SDK ve MCP üzerinden aynı Rust ürün komutlarıyla üretim ve dışa aktarım tamamlanır. Eşzamanlı isteğin yetkili yürütücüye iletilmesi veya açıklanabilir bir engelle durması ikinci yazanı ve yinelenen AI isteğini önler. HTTP host, SDK paket sınırı ve MCP yerleşimi henüz seçilmemiştir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Sürümlü HTTP/OpenAPI sözleşmesi ile SDK ve MCP aynı ürün komutlarını çağıracaktır. Yeni paketlerin fiziksel dağıtımı ve eşzamanlı istemcilerin mevcut yetkili yürütücüye nasıl ulaşacağı açık karardır.

## Alt Fazlar

### CLI Erişimi

Dış ajan yerel CLI ile aynı Rust ürün komutlarından üretim ve dışa aktarımı yürütür; ayrı ürün mantığı oluşturulmaz.

CLI ilk yazma isteğinden itibaren projenin tek yazma sahipliği kuralını uygular. Codex ajanı CLI üzerinden GameArtCraft ile üretim ve dışa aktarım tamamlar.

### Eşzamanlı Erişimde Tek Yazma Sahipliği

Masaüstü aynı projede iş yürütürken dış istemci ikinci yazan veya aynı işe yinelenen üretim başlatamaz; mevcut yürütücüye iletme ya da engelleme ilk olarak masaüstü ve CLI süreçleriyle doğrulanır.

Dış istek mevcut yürütücüye iletilir veya veri ve AI isteği oluşturmadan açıklanabilir engelle durur.

### MCP, REST ve SDK Erişimi

Her üç istemciyle aynı ürün komutları üzerinden üretim ve dışa aktarımın tamamlandığı ayrı ayrı sınanır; host ve paket yerleşimi henüz seçilmemiştir.

MCP, REST ve SDK istemcileri aynı ürün komutlarıyla üretim ve dışa aktarım tamamlar.

## Tamamlanma Ölçütleri

- Masaüstünde çalışan iş varken CLI, REST, SDK ve MCP istemcileri aynı üretim ve dışa aktarım davranışını kullanır. Aynı işi ikinci kez başlatma ve ikinci yazan girişimleri veri/AI isteği çoğalmadan yönlendirilir veya engellenir.

## Kapsam Sınırları

- CLI doğrudan Rust çekirdeğini çağırır. HTTP/OpenAPI host konumu, SDK paket sınırı, MCP adaptörünün yerleşimi ve sahiplik çözümü açık karardır; ayrı ürün mantığı veya oyun motoru eklentisi yoktur.
