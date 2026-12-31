# 18 · Character Art

Ortak: [DS](../design-system.md) · [Character Card](../mvp-02-godot-game-assets/15-references-and-character.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Jobs/Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [Onay](../mvp-01-single-image-production/07-approval.md). Karakterin portre, ekipman ve eşya görselleri üretilir; Character Card bağlı görselleri toplar.

**Yüzey sınırı:** 18.1 portre/ifade incelemesi, 18.2 ekipman katmanı, 18.3 eşya kompozisyonu ve Variant yüzeyidir. Adaylar ortak Composer, Review ve Approval üzerinden seçilir; ayrı üretim veya onay ekranı çizilmez. Hareketli pelerin 20.1’in klip varyantına aittir.

**Paper çizim durumu (21 Aralık 2026):** [18 · Character Art](https://app.paper.design/file/01MABXW9V2MJJ9MTJSMKX13SYC/Pa1) hazır. 31 Aralık 2026’da 18.1’in yedi, 18.2’nin dört, 18.3’ün beş ekranı çizildi. Ekranlar durağan çizimdir; sürükleme, sahne oynatma ve klavye yolu denenmedi. Ürün uygulaması başlamadı.

| Ekran | Ne çizilir |
| --- | --- |
| 18.1 · Portraits and expressions | Portre ve ifade şeridi, ifade başına onay |
| 18.2 · Equipment layers | Omuza hizalı pelerin, katman aç/kapat |
| 18.3 · Item composition and variants | Şövalye + kılıç bileşimi, kış Variant’ı |

## 18.1 · Portraits and expressions

**Artboard’lar**

- [x] `18.1 · Generate · Choose feelings on the map · 1440`
- [x] `18.1 · Jobs · Two faces ready, one without a picture · 1440`
- [x] `18.1 · Portrait Review · Knight portrait and expression strip · 1440`
- [x] `18.1 · Portrait Review · One approved expression and pending siblings · 1440`
- [x] `18.1 · Portrait Review · Hurt, second try · 1440`
- [x] `18.1 · Character · Portrait set complete · 1440`
- [x] `18.1 · Portrait Review · Narrow window, Codex offline · 760`

### İçerik ve eylemler

Aynı onaylı şövalye referansından portre ve ifade setini göster. Her görsel ayrı incelenir ve kullanılabilir bir görsel olarak onaylanır. Bir ifadenin onayı diğerlerinin durumunu değiştirmez.

**Paper kararları.** Her yüz ayrı istektir ve onaylı Calm’dan çizilir; yeni deneme önceki denemeden başlamaz. Resimsiz dönen yüz yalnız kullanıcı isteyince yeniden gönderilir. Hazır yüzler, diğerleri çizilirken sahnede oynar. Yüz testinde duygunun adı gizlidir, **Skip to the faces** testi atlar. **Trace** (`X`) Calm’a göre kayan pikselleri boyar. **Use only the face** yalnız yeni yüzü alır, kalanı Calm’dan korur; yerel işlemdir, çevrimdışı çalışır ve onay sayılmaz.

### Durumlar

Aday bekliyor, çiziliyor, resimsiz döndü, ayrı onaylı ifade, reddedilen ifade ve ikinci deneme, tamamlanan set, Codex çevrimdışı.

**İlgili ticket** [40.01](../../../specs/mvp-03-art-production-and-editing/40-portrait-expressions/tickets/01-portrait-and-expression-set.md)

## 18.2 · Equipment layers

**Artboard’lar**

- [x] `18.2 · Generate · Cape zone on the body · 1440`
- [x] `18.2 · Equipment · Body and cape visibility comparison · 1440`
- [x] `18.2 · Equipment · Cape aligned on Knight shoulder · 1440`
- [x] `18.2 · Character · Equipment by body place · 1440`

### İçerik ve eylemler

Aynı gövde üzerinde hizalı pelerin katmanını ayrı önizle ve aç/kapat. Omuz hizası ve öndeki kolun katman sırası birlikte incelenir. Hareketli pelerin [20.1](20-motion-tools.md) içindeki klip varyantına gider.

**Paper kararları.** Pelerin ayrı Asset olur ve `C` ile açılıp kapanır. Kılıç ve kalkan gövde çiziminin parçasıdır, kapatılmaz. Kapanan kol onayı durdurur; **Put the arm in front** sırayı yerel olarak düzeltir. Equipment, parçaları vücuttaki yerlerine göre dizer. Çizim davranışı gösterir, hizalama yöntemini 41.03 belirler.

### Durumlar

Hizalı katman, omuz/örtüşme sorunu, ayrı katman kaydı. Hizalama ve katman sırası 41.03 deneyine bağlıdır.

**İlgili ticket’lar** [41.01](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/tickets/01-align-an-equipment-layer.md) · [41.03](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/tickets/03-evaluate-the-equipment-layer-method.md)

## 18.3 · Item composition and variants

**Artboard’lar**

- [x] `18.3 · Generate · Place the sword before sending · 1440`
- [x] `18.3 · Composition · Approved Knight and sword to composite Candidate · 1440`
- [x] `18.3 · Generate · Keep or change for winter · 1440`
- [x] `18.3 · Composition · Winter variant with source lineage · 1440`
- [x] `18.3 · Composition · Winter variant approved · 1440`

### İçerik ve eylemler

Onaylı kılıç ve şövalye kaynaklarını ayrı açılabilir göster. Eldeki yerleşimden yeni Candidate oluşur ve Review’da incelenir. Onaylanırsa ortaya çıkan Asset, Character Card’a ilgili öğe olarak bağlanabilir. Kış görünümü kaynak ilişkisiyle ayrı Asset olarak onaylanır.

**Paper kararları.** Tutuş noktası ve açı gönderimden önce kaba olarak ayarlanır ve isteğe resim olarak eklenir. Kış görünümünde her parça için **Keep** veya **Change** seçilir; korunan parçalar dönüşte piksel piksel denetlenir. `B` Knight’ı gösterir.

**Çizilmeyenler.** Pelerin, kılıç ve kış işinin bekleme ve hata durumları ile dar penceresi 18.1’deki kalıbı kullanır.

### Durumlar

İki kaynak seçili, uygun yerleşim inceleniyor, bağımsız Variant onaylı.

**İlgili ticket’lar** [42.01](../../../specs/mvp-03-art-production-and-editing/42-item-character-composition/tickets/01-item-and-character-composition.md) · [43.01](../../../specs/mvp-03-art-production-and-editing/43-variant-reskin/tickets/01-asset-variants-and-reskins.md)

**Spec** [40](../../../specs/mvp-03-art-production-and-editing/40-portrait-expressions/spec.md) · [41](../../../specs/mvp-03-art-production-and-editing/41-layered-equipment/spec.md) · [42](../../../specs/mvp-03-art-production-and-editing/42-item-character-composition/spec.md) · [43](../../../specs/mvp-03-art-production-and-editing/43-variant-reskin/spec.md)
