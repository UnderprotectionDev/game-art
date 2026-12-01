# PNG ve Şeffaf PNG Dışa Aktarımı

Belirli bir onaylı revizyondan teslim PNG'si üretilir; ölçü, piksel blokları, palet ve saydamlık teslim dosyasında doğrulanır ve sonraki revizyonlar teslimi kendiliğinden değiştirmez.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Bu teslim MVP’nin bütünleşik kabul senaryosundaki ilk oyunda kullanılabilir şeffaf PNG sonucudur.

Paketlenmiş uygulamada ilk açılıştan şeffaf PNG teslimine kadar uçtan uca akış sınanır. Bu PNG teslimi paketlenmiş uygulamada sınanır. Gerçek native eklenti ve imzalı/notarize macOS dağıtımının son açılış kanıtı Faz 21’deki bütünleşik MVP kabulünde kaydedilir; Windows bir yayımlama taahhüdü değildir.

## Alt Fazlar

### Doğrulamalı PNG Teslimi

Onaylı Revision hedef ölçüyle yazılır ve çıkan PNG okunarak saydamlık ile pixel art için blok ve palet doğruluğu sınanır.

Son PNG'nin ölçüsü, piksel blokları, paleti ve saydamlığı dışa aktarımda kontrol edilir.

### Revizyona Bağlı Bağımsız Teslim

Onaylı asset'in yeni Revision'ı önceki oynanabilir PNG'yi otomatik değiştirmez; kullanıcı dışa aktarımı yeniden başlattığında ilgili revizyon teslim edilir.

Teslimin kaynak revizyonu bilinir; yeni revizyon teslimi değiştirmez, yeniden teslimi kullanıcı başlatır.

## Tamamlanma Ölçütleri

- Onaylı 64×64 şövalye oyunda açılan şeffaf PNG olarak alınır; hedef ölçü, pixel art blokları ve palet dosyada doğrulanır. Sonraki Revision onayından sonra önceki PNG kullanıcı yeniden dışa aktarmadıkça değişmez.
- 32×32 ve tam sayı ölçeklemesiyle hazırlanmış 64×64 teslim dosyaları uygulamada yeniden açılır. PNG’den okunan boyut 1:1 görünümde doğrulanır. Palet kilidi açıkken saydam olmayan pikseller kayıtlı paletle karşılaştırılır.

## Kapsam Sınırları

- Yalnız onaylı revizyonlar teslim kaynağıdır. HD için açıkça talep edilmemiş pixel art dönüşümleri yapılmaz. Godot ve çoklu format teslimi MVP 2'ye aittir.
