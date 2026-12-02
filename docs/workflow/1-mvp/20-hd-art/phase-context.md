# HD Görsel Hazırlama

HD sanat türünde üretim, saydamlaştırma, temizlik ve teslim boyunca pixel art grid'i, tam sayı blokları ve palet kilidi kendiliğinden uygulanmaz; kaynak ve hedef ölçü ayrı görünür. Seçilen ölçü ve saydamlık teslim PNG’sinde doğrulanır.

## Uygulama kuralları

Kesin HD Target Size, Source ölçüsü ayrı kalacak şekilde oran korumalı yerel örnekleme (contain şeffaf padding veya açık cover crop; otomatik germe yok) ile elde edilir. 2K ve 4K teslim desteklenecek, native 2K/4K vaat edilmez. HD’ye pixel-grid/binary alpha/palet zorlanmaz. MVP’nin HD teslimi klasik yerel yeniden örnekleme ile tamamlanır; öğrenilmiş super-resolution zorunlu MVP bağımlılığı değildir. Tahmini yeni detay üreten ücretsiz yerel SR ve kaynak-sadakati düzeltmesi MVP 2, 59 kapsamında seçenek olarak doğrulanır.

## Tamamlanma Ölçütleri

- Profil kapalıyken HD karakter üretilip saydamlaştırılır, silgiyle düzeltilir ve seçilen hedef ölçüde şeffaf PNG alınır; önceki pixel art palet kilidi veya tam sayı blokları görünmez.

## Kapsam Sınırları

- HD yeni GPT Image modeli değildir. Aynı üretim ve onay yaşam döngüsü kullanılır; teknik pixel art zorlamaları ancak açık seçimle uygulanır.
