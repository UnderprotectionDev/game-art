# Ek Arşiv Klasörü Bağlama

Arşiv yerinde taranır, aynı adlı klipler yolları ve oynatılan önizlemeleriyle ayırt edilir. Yalnız seçilen sürüm projeye alınır, disk çıkarıldığında oynar ve erişilemeyen adayın kaynak yolu görünür.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### Arşivi yerinde kataloglama

Örnek harici disk arşivindeki yüzlerce çizim ve klip kaynağında taranır; aynı isim taşıyan farklı yollar ayrı gösterilir.

Bağlanan klasördeki dosyalar taşınmadan taranır; benzer adlar yollarıyla ayırt edilir.

### Seçilen arşiv sürümünü projeye alma

Kullanıcı oynatıp seçtiği arşiv sürümünü proje dosyalarına alır; kaynak diskin yokluğunda alınan klip oynarken alınmayan dosya ilişkisinin erişilemezliği anlaşılır.

Sadece seçilen sürüm proje içinde korunur; disk çıkarıldığında oynar, alınmayan adayın kaynağına erişilemediği gösterilir.

## Tamamlanma Ölçütleri

- 600 çizimlik harici disk yerinde kataloglanır; aynı adlı klipler yollarıyla ayrılır, yalnız seçilen sürüm içe alınır. Disk çıkarılıp proje yeniden açıldığında alınan klip oynar ve diğer kaynak erişilemez görünür.

## Kapsam Sınırları

- Arşivin tamamı projeye kopyalanmaz; harici özgün dosyalar değiştirilmez. Bulut senkronizasyonu ve otomatik ihtiyaç onayı yoktur.
