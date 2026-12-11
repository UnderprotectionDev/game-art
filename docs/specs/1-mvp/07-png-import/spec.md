# 07 — Single PNG Import

## Problem Statement

Harici çizimin konumu değiştiğinde projedeki çalışma kaybolabilir.

## Solution

Kullanıcı harici bir PNG'yi yerel düzenleme için projeye alır; özgün dosyaya dokunulmaz ve içe alınan kaynak dış dosya taşınsa da projede kalır.

## User Stories

1. Oyun geliştiricisi olarak tek PNG’yi projeye almak istiyorum. Böylece çevrimdışı düzenleyebilirim.
2. Oyun geliştiricisi olarak dış dosyayı taşıdıktan sonra projeyi açmak istiyorum. Böylece korunan kopyadan devam edebilirim.

## Implementation Decisions

Projedeki kopya düzenleme kaynağıdır. Dışarıdaki özgün PNG kendi konumunda kalır.

Paper 01.3 ile native dosya seçimi yalnız önizleme başlatır. Önizlemede gerçek decode ölçüsü, dosya boyutu, kaynak yolu ve görsel gösterilir; yalnız **Import and edit** onayıyla korunan Source ve Candidate oluşturulur. Onay, incelenen dosya içeriğinin hash'ine ve aktif Project'e bağlıdır. Değişen dosya yeni önizleme/onay gerektirir; iptalde kayıt oluşmaz, kopyalama hatası güvenli biçimde aynı seçimle tekrar denenebilir. Import ayarları Editor taslağıdır; hedef ölçü kaynak ölçüsünü değiştirmez ve ancak gerçek düzenleme uygulandığında ayrı sonuç/yerel tarif oluşur. Mevcut pixel-grid ölçü sözleşmesi ve henüz tamamlanmamış HD boyutlandırma (20.01) korunur.

## Testing Decisions

Kaynak PNG taşındıktan sonra proje çevrimdışı açılır ve iç kopya düzenlenir.

- Harici PNG çevrimdışı projeye alınır; kaynak dosya değişmez ve taşındıktan sonra proje yeniden açıldığında iç kopya düzenlenebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` ve `storage/project_files` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Tekil PNG içe aktarmadır; ek arşiv tarama veya dosya ağacı kopyalama bu aşamada yoktur.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/07-png-import/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)

### Local Tickets

- [01 — Single PNG Import](tickets/01-single-png-import.md)
