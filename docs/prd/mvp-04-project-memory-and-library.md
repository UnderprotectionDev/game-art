# MVP 4 — Proje hafızası ve kütüphane

## Amaç

Görsel ihtiyaçlarını tasarım dokümanından takip etmek, arşiv ve kütüphanedeki varlıkları yeniden kullanmak ve üretim girdilerinin sürümlerini kaydetmek.

Başlangıç koşulu: [MVP 3 kabul kaydı (66.02)](../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

## Kapsam

Spec 67–80 bu MVP’nin kapsamıdır. [MVP 4 spec ve ticket klasörü](../specs/mvp-04-project-memory-and-library).

| Özellik | Kimlik | Not |
| --- | --- | --- |
| Tasarım dokümanı | CTX-008 |  |
| Dokümandan asset listesi | CTX-009 |  |
| Proje canvas'ı | CTX-010 |  |
| Proje hafızası ve kurallar | CTX-012 |  |
| Çoklu stil profili ve temaya atama | Kullanıcı kararı |  |
| Asset'i birden çok projede kullanma | LIB-003 |  |
| Ayarları yeniden kullanma | LIB-005 |  |
| Sürüm geçmişi | LIB-006 |  |
| Çöp kutusu | LIB-008 |  |
| Teslim durumu | LIB-012 |  |
| Saklama ve temizlik | LIB-013 |  |
| Projeye ek klasör bağlama ve kataloglama (MVP’de tekil PNG içe aktarma) | LIB-014 |  |

## Senaryo

1. Tasarım dokümanından asset listesi çıkar. Aynı adlı iki arşiv klibini kaynak yolları ve önizlemeleriyle ayırt et. Seçilen yürüyüşü işe bağla ve diski çıkar. Onaylı klip projeden oynar, saldırı ihtiyacı açık kalır.
2. Referansları, notları ve görselleri proje canvas’ında bağla. İki tema için ayrı stil profili ata ve bir proje kuralını yalnız bir üretim işinden çıkar. Kayıtta kullanılan referans ve kural sürümlerini yeniden aç. Önceki ayarları yeni işe yükle.
3. Bir düzeltmeyi geçmişten geri al ve silinen öğeyi çöp kutusundan kurtar. İki proje farklı seçilmiş Asset Revision’larını korur. Teslim durumunu işaretle ve saklama süresi sonunda korunması gereken Source, Revision ve teslimi yeniden aç.
4. Paketlenmiş uygulamada arşiv, kütüphane, proje bağlamı ve sürüm işlemlerinin yerel kısımlarını ağ ve Codex oturumu kapalıyken doğrula. Seçili sürümler korunur ve yerel işlemler AI isteği oluşturmaz.

## Kabul

[MVP 4 kabul kaydı (80.02)](../specs/mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) bu aşamanın sonuçlarını ve kanıtlarını toplar.

## Sonraki aşama

[MVP 5 — Otomasyon ve teslim](mvp-05-automation-and-delivery.md)
