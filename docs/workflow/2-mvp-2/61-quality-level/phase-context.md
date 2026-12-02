# Kalite Seviyesi Seçimi

Mevcut App-server kaliteyi otomatik seçer. Native kalite kontrolü kullanılamaz gösterilir; normal üretim, ayrıntı tarifi ve yerel kalite iyileştirme ayrı kullanılabilir. Gelecekte belgelenmiş native seviyeler doğrulanırsa seçici açılır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Mevcut App-server native quality parametresi sunmuyor (auto). Seçici kapalı ve normal üretim devam eder; ayrıntı prompt’u, taslak/final tarifi ve mevcut grid/palet/HD yerel iyileştirmeleri gerçek model kalite düzeyi olarak etiketlenmez. Önizleme ve kaynak korunur; ayrı SR yalnız 59’daki yöntem kullanılabilir olduğunda sunulur. Bu faz ikinci bir kalite motoru kurmaz.

## Tamamlanma Ölçütleri

- Güncel App-server’da native kalite kapalı, normal üretim çalışır ve quality alanı gönderilmez. Ayrıntı tarifi ve yerel iyileştirme ayrı; yerel işlem 0 yeni AI isteği.

## Kapsam Sınırları

- Aynı GPT Image modeli kullanılır; native kalite desteğinin yokluğu yerel kalite iyileştirme ve normal üretim kabulünü engellemez; yalnız gelecekte desteklenen native seçimin olumlu testi koşulludur.
