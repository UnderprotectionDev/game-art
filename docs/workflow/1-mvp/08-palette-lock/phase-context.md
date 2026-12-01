# Palet Kaydı ve Palet Kilidi

Palette tekrar kullanılabilir renk kümesi olarak kaydedilir; Palette Lock açıkken saydam olmayan renkler bu kümeyle sınırlanır. HD’de açıkça istenmeyen palet dönüşümü uygulanmaz.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Palet kilidi önce yerel dönüşümden çıkan PNG yeniden okunarak sınanır. Aynı renk kontrolü PNG dışa aktarımında teslim dosyasına, HD kabulünde de kilidi kapalı görsele uygulanır.

## Alt Fazlar

### Palet kaydetme

Örneğin 16 renkten oluşan küme kayıtlı Palette olur ve sonraki çalışmalar için seçilebilir.

Seçilen renk kümesi projede saklanır.

### Palet kilidini uygulama

Saydam olmayan renkler için kesin kısıt uygulanır; kaynak ve dönüşüm sonucu ayrıdır, saydamlık korunur.

Kilit açıkken saydam olmayan pikseller seçili paletle sınırlanır.

## Tamamlanma Ölçütleri

- 16 renklik palet yeniden açılışta erişilir; kilit uygulanmış yerel PNG yeniden okunur ve saydam olmayan bütün renklerin seçili palette olduğu doğrulanır. Kilit kapalı HD görsel zorla değiştirilmez.

## Kapsam Sınırları

- Palet kilidi yalnızca prompt önerisi değildir. Renk eşlemesinin etkileşimli düzenleme davranışı ayrı özellik kapsamındadır.
