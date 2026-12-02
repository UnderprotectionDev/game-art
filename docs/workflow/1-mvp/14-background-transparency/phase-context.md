# Arka Plan Kaldırma ve Saydamlık Eşiği

Arka plan kaldırılır, chroma-key temizliği ve saydamlık eşiği aynı adayın eşik öncesi kaynağından yeniden uygulanarak hedef ölçüde ince ayrıntı korunur.

## Alt Fazlar

### Arka Plan Kaldırma

Bir görselin arka planı ayrılır. GPT Image mı yerel araç mı kullanılacağı ve ince ayrıntıyı koruyan ara görselin elde edilmesi deneyle belirlenecektir.

Adayın arka planı kaldırılarak saydam görsel elde edilir.

### Korunan Kaynaktan Saydamlık Eşiği

Eşik her değiştiğinde korunmuş eşik öncesi yerel görselden hesaplanır; kesilmiş ince kılıç ucunu geri görmek için AI'ya yeniden başvurulmaz.

Eşik geri çekildiğinde kaybolan ince ayrıntı yeni üretim işi açmadan geri gelir.

## Uygulama kuralları

Önce gerçek alfa kanalı decode edilir; RGBA adı tek başına şeffaflık değildir. Gerçek alfa varsa özgün eşik öncesi kaynak tutulur. Opak fon için yerel border-connected ayırma; tek nesne için görünür çekirdek ve alfa çevre gürültüsü temizliği tercih edilir. Birden çok anlamlı ayrık öğe veya belirsiz eşik durumunda otomatik silme reddedilir. Kullanıcı eşik değiştirince aynı korunmuş kaynaktan tekrar hesaplanır. VFX/glow/parıltıya binary-alpha ve tek nesne varsayımı uygulanmaz.

## Tamamlanma Ölçütleri

- Şövalyenin ince kılıç ucu eşik artırıldığında kaybolur, azaltıldığında eşik öncesi kaynaktan geri gelir; sonuç hedef ölçüde önizlenir ve ikinci AI işi oluşmaz.
- Kılıç ucunu koruyan düzeltme onaylandığında aynı şövalye Asset’ine yeni Revision eklenir ve önceki Revision yeniden açılabilir.

## Kapsam Sınırları

- Arka plan ayırma AI veya yerel araç olabilir, henüz seçilmemiştir. Chroma-key ve eşik sonrası dönüşüm yerel ve çevrimdışıdır; iki zeminli VFX kontrolü MVP 2'de genişler.
