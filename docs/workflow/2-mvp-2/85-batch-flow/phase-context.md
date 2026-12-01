# Toplu ve Koşullu Akış

Reçete bir liste/koşula göre işleri yürütür: on eşyalık pakette ilk örnek onaylanana kadar diğer dokuz iş bekler; onaylanan ayarlarla kalan dokuz başlar ve ilk örnek pakete yalnız bir kez girer.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Tamamlanma Ölçütleri

- On eşyadan önce yalnız sandık üretilir; 1:1 inceleme ve 32×32 kontrolü sonrası ret ve ayar değişikliği yalnız sandığı yeniler. Onay sonrasında dokuz iş başlar, tamamlanmış pakette sandık bir kez bulunur.

## Kapsam Sınırları

- Onay öncesinde kalan dokuz iş için Codex isteği gönderilmez. Tek brief ile genel paket üretimi ayrı feature'dır.
