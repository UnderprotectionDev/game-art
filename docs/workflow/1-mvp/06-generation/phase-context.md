# AI ile Aday Üretimi

Kullanıcı doğrulanmış üretim seçenekleriyle metinden veya referanstan karakter, yaratık, NPC, obje ve eşya adayları üretir; sanat türü, Target Size ve kaynak ölçüsü ayrı tutulur.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Referansla üretimi bu fazda sınamak için örnek projede kayıtlı onaylı bir şövalye Revision’ı kullanılır. Kullanıcının dört yeni adaydan şövalyeyi seçip onaylaması ve kendi onayladığı Revision ile yeni poz üretmesi, aday onayı fazında uçtan uca sınanır.

## Alt Fazlar

### Üretim Yetenek Listesi

PRD 0'da yazılı kaydedilen kontroller ve oturumda doğrulanabilen yetenekler sunulur; desteklenmeyen kontrol kullanılabilir gibi gösterilmez.

Oturumda desteklenen üretim seçenekleri PRD 0 kaydına dayanarak listelenir.

### Metinden Çoklu Aday

Ayşe şövalye, sandık veya iksir tarif eder; pixel art/HD seçimi, hedef ölçü ve aday sayısı Generation Job girdilerine ayrıştırılır.

Tarif, hedef ölçü, grid ve sanat türüyle istenen aday sayısı karşılanır; dört aday ayrı sağlayıcı istekleriyle üretilebilir.

### Referanstan Aday

Onaylı şövalye görseli referans olarak seçilir, poz tarifi verilir; yeni sonuç bağımsız aday kimliğiyle incelenir ve önceki görsel değişmez.

Onaylı görsel referans verilerek aynı karakter farklı pozda aday olarak üretilir.

## Tamamlanma Ölçütleri

- Ayşe 32×32 hedefiyle dört aday ve daha sonra onaylı şövalye referansıyla yeni poz üretir; her sonuç aday olarak ayrıdır, sağlayıcının kaynak çözünürlüğüne zorlanmaz ve açık yetenek kontrolü kullanılır.
- Her adayın Source’u ve üretimi açıklayan sürümlü Generation Record proje klasöründe saklanır. Kayıttan prompt, ayarlar, kullanılan referans ve Generation Attempt bulunabilir.

## Kapsam Sınırları

- Doğrudan 32×32 GPT Image üretimi vaat edilmez; piksel doğruluğu yerel araçlarla sağlanır. Kalite, maske, ara görsel ve çoklu referansın MVP 2 kapsamı ayrı koşullara bağlıdır.
