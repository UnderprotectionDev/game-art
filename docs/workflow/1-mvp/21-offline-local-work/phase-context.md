# Çevrimdışı Yerel Çalışma

İnternet veya Codex oturumu yokken proje açma, galeri, tekil PNG içe aktarma, yerel araçlar, onay ve PNG dışa aktarımı AI işi açmadan çalışır.

MVP’nin bütünleşik başarısı ilk oyunda kullanılan şeffaf PNG’ye kadar geçen süre, harici araçsız kabul oranı, onaylı yeni AI asset’i başına gerçek AI istek sayısı, onaylı asset başına etkin yerel düzeltme süresi, ilk Generation Job’da kabul oranı ve yalnız yerel düzeltmeyle çözüm oranıyla değerlendirilir. Aynı işte başarısız aday sırasının yeni Generation Attempt’i yeni ilk iş sayılmaz fakat istek sayısına dahildir; saf yerel içe aktarım AI asset’i sayısına dahil edilmez. Sağlayıcı bekleme süresi etkin yerel düzeltme süresine girmez. Ölçüm yerel iş kayıtları ve kullanıcı gözlemiyle yapılır; boş ölçüm kümesinde oran raporlanmaz, hedef değerler ilk deneylerden sonra belirlenecektir.

## Alt Fazlar

### Bağlantısız Yerel Akış

İnternet veya oturum yokken kullanıcı mevcut projeden içe alınan görseli yerel grid, chroma, renk, silgi ve ölçekle düzeltir, onaylar, PNG alır.

İçe aktarılan PNG yerel araçlarla düzeltilip onaylanır ve dışa aktarılır; yeniden açılışta erişilebilir kalır.

### AI İşlemlerini Açıkça Ayırma

AI üretimi veya prompt düzenleme gibi bağlantı gerektiren işlemler açıkça kullanılamaz görünür; galeri ve yerel düzenleme bundan etkilenmez.

AI gerektiren işlemler bağlantı yokken kullanılamaz olarak bildirilir.

## Tamamlanma Ölçütleri

- Bağlantı kesikken proje açılır, galeri kullanılır, harici PNG içe alınır; grid, chroma-key, eşik, renk, silgi/geri alma, tam sayı ölçek, onay ve dışa aktarım tamamlanır. Yeniden açıldığında kaynak ve sonuç erişilir, AI iş günlüğünde yeni gönderim yoktur.

MVP 2’ye geçmeden önce paketlenmiş uygulamada [MVP kabul senaryosu](../../../prd/1-mvp.md#senaryo) baştan sona yürütülür. Bağlantı açıkken şövalye prompt ile düzenlenir, yerel araçlarla tamamlanıp onaylanır ve oyunda 64×64 şeffaf PNG olarak açılır. Stil kapalı HD örneği kendi hedef ölçüsünde teslim edilir. Ardından bağlantı kesilir ve yukarıdaki yerel akış aynı projede sınanır.

- Paket kabulünde gerçek App-server araç/turn ayrımı, 4 aday, yerel 16/32/64/128 px ve HD kesin ölçü, bağlantısız seed’siz renk eşleme ve isteğe bağlı malzeme seed tekrarı; sahte sağlayıcıyla bozuk PNG, geciken terminal ve yinelenen olay senaryoları ayrı sınanır.

## Kapsam Sınırları

- AI gerektiren işlemler çevrimdışı çalışıyormuş gibi gösterilmez. Tamamlanmış yerel çalışma bulut eşitlemesi anlamına gelmez.
