# 06 — AI Candidate Generation

## Problem Statement

Tarifimi oyunda kullanacağım ölçüyle verebilmem ve sağlayıcının gerçekten sunduğu seçenekleri bilmem gerekiyor.

## Solution

Kullanıcı doğrulanmış üretim seçenekleriyle metinden veya referanstan karakter, yaratık, NPC, obje ve eşya adayları üretir; sanat türü, Target Size ve kaynak ölçüsü ayrı tutulur.

## User Stories

1. Oyun geliştiricisi olarak desteklenen seçenekleri görmek istiyorum. Böylece uygulanabilir bir istek hazırlayabilirim.
2. Oyun geliştiricisi olarak metinden dört aday almak istiyorum. Böylece alternatifleri karşılaştırabilirim.
3. Oyun geliştiricisi olarak onaylı şövalyeyi referans vermek istiyorum. Böylece yeni pozu ayrı aday olarak inceleyebilirim.

## Implementation Decisions

Referansla üretimi bu fazda sınamak için örnek projede kayıtlı onaylı bir şövalye Revision’ı kullanılır. Kullanıcının dört yeni adaydan şövalyeyi seçip onaylaması ve kendi onayladığı Revision ile yeni poz üretmesi, aday onayı fazında uçtan uca sınanır.

### List Supported Generation Controls

App-server sağlayıcı kabiliyetleri ve oturumda doğrulanabilen yetenekler sunulur; desteklenmeyen kontrol kullanılabilir gibi gösterilmez.

Oturumda desteklenen üretim seçenekleri mevcut App-server destek matrisi ve oturum denetimine dayanarak listelenir.

### Generate Multiple Candidates from Text

Ayşe şövalye, sandık veya iksir tarif eder; pixel art/HD seçimi, hedef ölçü ve aday sayısı Generation Job girdilerine ayrıştırılır.

Tarif, hedef ölçü, grid ve sanat türüyle istenen aday sayısı karşılanır; dört aday ayrı sağlayıcı istekleriyle üretilebilir.

### Generate a Candidate from a Reference

Onaylı şövalye görseli referans olarak seçilir, poz tarifi verilir; yeni sonuç bağımsız aday kimliğiyle incelenir ve önceki görsel değişmez.

Onaylı görsel referans verilerek aynı karakter farklı pozda aday olarak üretilir.

### Uygulama kuralları

Metinden ve referanstan yeni Pixel art Candidate üretirken Rust, prompt'a seçili Target Size'ın genişliğini ve yüksekliğini mantıksal sprite ölçüsü olarak ekler. Prompt net silüet, sınırlı renk paleti ve tek bir ızgarada iri, eşit boyutlu kare pikseller ister. Ayrıca sprite'ın küçük bir kenar boşluğuyla kadrajı doldurmasını ve ayırt edici parçaların sert kenarlı, kontrast düz renk gruplarıyla çizilmesini ister. `generation.sentSettings.prompt` sağlayıcıya gönderilen tam metni saklar. Exact Target Size yerel hazırlamada elde edilir. [Ürün kararı](https://github.com/UnderprotectionDev/game-art/issues/133)

App-server metin, referans ve tam görsel prompt edit üretir; şeffaflık doğrulandı; ayrı karakter/poz referansı tek deney örneğinde gözlendi (iki referans arayüzü MVP 2); aktif oturum kabiliyeti ayrıca doğrulanır. Dört aday dört ayrı turn ile istenir. Native quality, exact source size, mask, partial_images ve AI seed alanları sunulmaz; devre dışı kontroller gönderilmez. 16×16, 32×32, 64×64, 128×128 gibi Target Size değerleri kaynak üretim ölçüsü değil yerel hazırlama hedefidir. Source doğrulanıp korunur; prompt, gönderilen/gerçekten kullanılan referanslar ve sonuç kaydı [Generation Record sözleşmesine](../17-library/spec.md#generation-record-sözleşmesi) göre doldurulur. Araç inputImages metadata varsa bildirilen kaynak doğrulanır, yoksa doğrulanamadı olarak kalır. Görsel içerik kullanıcı onayı ister.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Ayşe 32×32 hedefiyle dört aday ve daha sonra onaylı şövalye referansıyla yeni poz üretir; her sonuç aday olarak ayrıdır, sağlayıcının kaynak çözünürlüğüne zorlanmaz ve açık yetenek kontrolü kullanılır.
- Her adayın Source’u ve üretimi açıklayan sürümlü Generation Record proje klasöründe saklanır. Kayıttan prompt, ayarlar, kullanılan referans ve Generation Attempt bulunabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Doğrudan 32×32 GPT Image üretimi vaat edilmez; piksel doğruluğu yerel araçlarla sağlanır. Native kalite, maske ve ara görsel kapalı; ilgili MVP 3 yerel alternatifleri ayrı ürün kabulüne tabidir.

## Further Notes

- [Product Requirements](../../../prd/mvp-01-single-image-production.md)

### Local Tickets

- [01 — List Supported Generation Controls](tickets/01-list-supported-generation-controls.md)
- [02 — Generate Multiple Candidates from Text](tickets/02-generate-multiple-candidates-from-text.md)
- [03 — Generate a Candidate from a Reference](tickets/03-generate-a-candidate-from-a-reference.md)
