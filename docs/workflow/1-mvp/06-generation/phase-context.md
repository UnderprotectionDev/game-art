# AI ile Aday Üretimi

Kullanıcı doğrulanmış üretim seçenekleriyle metinden veya referanstan karakter, yaratık, NPC, obje ve eşya adayları üretir; sanat türü, Target Size ve kaynak ölçüsü ayrı tutulur.

Referansla üretimi bu fazda sınamak için örnek projede kayıtlı onaylı bir şövalye Revision’ı kullanılır. Kullanıcının dört yeni adaydan şövalyeyi seçip onaylaması ve kendi onayladığı Revision ile yeni poz üretmesi, aday onayı fazında uçtan uca sınanır.

## Alt Fazlar

### Üretim Yetenek Listesi

App-server sağlayıcı kabiliyetleri ve oturumda doğrulanabilen yetenekler sunulur; desteklenmeyen kontrol kullanılabilir gibi gösterilmez.

Oturumda desteklenen üretim seçenekleri mevcut App-server destek matrisi ve oturum denetimine dayanarak listelenir.

### Metinden Çoklu Aday

Ayşe şövalye, sandık veya iksir tarif eder; pixel art/HD seçimi, hedef ölçü ve aday sayısı Generation Job girdilerine ayrıştırılır.

Tarif, hedef ölçü, grid ve sanat türüyle istenen aday sayısı karşılanır; dört aday ayrı sağlayıcı istekleriyle üretilebilir.

### Referanstan Aday

Onaylı şövalye görseli referans olarak seçilir, poz tarifi verilir; yeni sonuç bağımsız aday kimliğiyle incelenir ve önceki görsel değişmez.

Onaylı görsel referans verilerek aynı karakter farklı pozda aday olarak üretilir.

## Uygulama kuralları

App-server metin, referans ve tam görsel prompt edit üretir; şeffaflık doğrulandı; ayrı karakter/poz referansı tek deney örneğinde gözlendi (iki referans arayüzü MVP 2); aktif oturum kabiliyeti ayrıca doğrulanır. Dört aday dört ayrı turn ile istenir. Native quality, exact source size, mask, partial_images ve AI seed alanları sunulmaz; devre dışı kontroller gönderilmez. 16×16, 32×32, 64×64, 128×128 gibi Target Size değerleri kaynak üretim ölçüsü değil yerel hazırlama hedefidir. Source doğrulanıp korunur; prompt, gönderilen/gerçekten kullanılan referanslar ve sonuç kaydı [Generation Record sözleşmesine](../../../specs/1-mvp/17-library/spec.md#generation-record-sözleşmesi) göre doldurulur. Araç inputImages metadata varsa bildirilen kaynak doğrulanır, yoksa doğrulanamadı olarak kalır. Görsel içerik kullanıcı onayı ister.

## Tamamlanma Ölçütleri

- Ayşe 32×32 hedefiyle dört aday ve daha sonra onaylı şövalye referansıyla yeni poz üretir; her sonuç aday olarak ayrıdır, sağlayıcının kaynak çözünürlüğüne zorlanmaz ve açık yetenek kontrolü kullanılır.
- Her adayın Source’u ve üretimi açıklayan sürümlü Generation Record proje klasöründe saklanır. Kayıttan prompt, ayarlar, kullanılan referans ve Generation Attempt bulunabilir.

## Kapsam Sınırları

- Doğrudan 32×32 GPT Image üretimi vaat edilmez; piksel doğruluğu yerel araçlarla sağlanır. Native kalite, maske ve ara görsel kapalı; ilgili MVP 2 yerel alternatifleri ayrı ürün kabulüne tabidir.
