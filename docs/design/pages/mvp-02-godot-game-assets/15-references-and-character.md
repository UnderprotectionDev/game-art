# 15 · References & Character

Ortak: [DS](../design-system.md) · [Subject workspace](../mvp-01-single-image-production/00-shared-shell.md#004--subject-workspace-mvp-2-genişleme-sözleşmesi) · [Library](../mvp-01-single-image-production/08-library-and-asset-detail.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Review](../mvp-01-single-image-production/05-jobs-and-candidate-review.md) · [Clip Editor](12-clip-editor-and-sprite-sheet.md). Referans girdileri, karakter kartı, yönler ve reskin.

**Yüzey sınırı:** 15.1 Library’deki referans setleri ve Composer’daki gönderim girdileridir. 15.2 ve 15.3 Subject workspace içinde aynı Character Card’ın bölümleridir (kart, Views ve Animations). 15.4 Composer ve Review’da ayrı bir hedef karakter klibidir. Oynatma ve düzenleme için 12 kullanılır; ayrı karakter editörü çizilmez.

**Paper çizim durumu (21 Aralık 2026):** [15 · References & Character](https://app.paper.design/file/01MABXDF45WP1ZH5EPV9B97E6V/Pa1) hazır; 15.2’nin üç ekranı çizildi. 15.3’ün Views ve Review ekranları 29 Aralık 2026’da Paper’da çizilmiş bulundu. 15.1’in beş ekranı çizildi ve 29 Aralık 2026’da uygulandı. 15.3’ün Animations matrisi, tek yön incelemesi ve yerel palet eşleme ekranı 30 Aralık 2026’da 33 ile uygulandı.

| Ekran | Ne çizilir |
| --- | --- |
| 15.1 · Reference sets & submission | Rol atanmış setler, gönderilen girdiler, kapasite |
| 15.2 · Character card | Poz, görünüm, portre, ekipman, yürüyüş |
| 15.3 · Direction views and animations | Yön ızgarası, klip × yön, tek yön yenileme |
| 15.4 · Animation reskin | Goblin hedefi, Knight kareleri, ayrı klip |

## 15.1 · Reference sets & submission

**Artboard’lar**

- [x] `15.1 · Reference Set · Style and pose roles · 1440`
- [x] `15.1 · Generate · Character and pose file preview · 1440`
- [x] `15.1 · Generate · Explicit one-image fallback · 1440`
- [x] `15.1 · Generate · Third reference exceeds capacity · 1440`
- [x] `15.1 · Review · Sent and confirmed inputs · 1440`

**Paper’dan bilinçli farklar.** Tek görsel ekranı bağlantı tanısının bildirdiği kapasiteyi gösterir. Aracın kullandığı görseller Jobs incelemesinde gösterilir. Karakter önerisi “Keeps Knight the same” der. Seçili amaç zemini `workbench-selection-surface` token’ıdır.

### İçerik ve eylemler

Seçilen görselleri stil, konu veya poz rolüyle set olarak sakla. Composer’da gönderilecek dosyalar, roller ve kaynak sürümleri görünür. Tek girdi desteklendiğinde onaylı karakter varsayılan olarak önerilir. Kullanıcı gönderilecek görseli değiştirebilir ve pozu metinle belirtebilir. Değişen kabiliyette onay alınır. Generation Record’da gönderilen girdiler/hash’ler ile sağlayıcıdan doğrulanan girdiler ayrı gösterilir. Review karakter kimliğini ve pozu ayrı değerlendirir.

### Durumlar

İki girdi, açık tek girdi seçimi ve üçüncü girdide gönderim engeli. Daha yüksek sınır 30.02’nin belgelenmiş kapasite ve gerçek izinli oturum kabulüne bağlıdır.

**İlgili ticket’lar** [30.01](../../../specs/mvp-02-godot-game-assets/30-reference-sets/tickets/01-save-style-and-content-reference-sets.md) · [30.02](../../../specs/mvp-02-godot-game-assets/30-reference-sets/tickets/02-generate-with-character-and-pose-references.md)

## 15.2 · Character card

**Artboard’lar**

- [x] `15.2 · Character · Knight overview with linked assets · 1440`
- [x] `15.2 · Character · Portrait, pose and equipment inspection · 1440`
- [x] `15.2 · Character · New subject with empty sections · 1440`

### İçerik ve eylemler

Knight altında poz, görünüm, portre, ekipman ve ilk dilimin onaylı yürüyüşünü birlikte incele. Kart ilişkileri Asset kimliği üzerinden kurulur. Önizleme seçili Revision’ı gösterir. Portre ve ekipman girdileri Import ile onaylanmış tekil PNG olabilir. Her bağlı Asset kendi kimliğini ve detay girişini korur.

### Durumlar

Bağlı Asset’leri olan kart ve boş bölüm. Üretim gereken yerde mevcut Composer’a ilgili karakter bağlamıyla geçilir.

**İlgili ticket** [31.01](../../../specs/mvp-02-godot-game-assets/31-character-card/tickets/01-character-card.md)

## 15.3 · Direction views and animations

**Artboard’lar**

- [x] `15.3 · Views · Four directions and distinct camera angle · 1440`
- [x] `15.3 · Views · Eight directions with rejected northwest · 1440`
- [x] `15.3 · Animations · Walk direction matrix and playback · 1440`
- [x] `15.3 · Review · Northwest only and equipment check · 1440`

### İçerik ve eylemler

Views yön ızgarası ve Animations klip × yön matrisi. Kamera açısı, bakış yönü, referans Revision’ı, ortak hedef ölçü, palet ve baseline okunur. Asimetrik ekipman, kılıç eli ve açı görsel onay gerektirir. Her yön ayrı incelenir ve onaylanır. Yalnız reddedilen kuzeybatı seçilerek yeniden üretim başlatılır. Yerel palet eşleme örneğinde malzeme ve seed görünür, alfa ve geometri korunur. Godot yönlü teslimi [13.2](13-godot-delivery.md#132--spriteframes-delivery) ve [13.3](13-godot-delivery.md#133--same-path-redelivery--receipt) üzerinden yapılır.

### Durumlar

Approved, In review, Set aside ve Missing. Onaylı diğer yönler korunur. Paper’da hazırlanan, başarısız ve henüz yapılmamış yön, ilk kamera ve ekipman seçimi, Generate’teki yön isteği ve dar pencere çizilmemiştir; 32.01 bunları aynı bileşenlerle kurdu. Review ekranı yürüyüş klibini gösterir; statik görünümde oynatma ve kare şeridinin yerinde yerel denetimler ve bütün yönler durur. Yerel araçlar ve AI gönderimi ortak uygunluk durumlarını kullanır. Animations’ta hazırlanan, incelemede bekleyen, başarısız ve eksik klip, farklı uzunluktaki klipler, yeni hareket isteği ve dar pencere çizilmemiştir; 33.01 bunları aynı bileşenlerle kurdu.

**İlgili ticket’lar** [32.01](../../../specs/mvp-02-godot-game-assets/32-direction-views/tickets/01-four-and-eight-direction-character-views.md) · [33.01](../../../specs/mvp-02-godot-game-assets/33-multi-direction/tickets/01-approve-walk-clips-by-direction.md) · [33.02](../../../specs/mvp-02-godot-game-assets/33-multi-direction/tickets/02-deliver-direction-named-clips-in-spriteframes.md)

## 15.4 · Animation reskin

**Artboard’lar**

- [x] `15.4 · Generate · Goblin and Knight walk frame references · 1440`
- [x] `15.4 · Generate · Select one supported reference · 1440`
- [x] `15.4 · Review · Goblin identity and motion playback · 1440`
- [x] `15.4 · Review · Motion mismatch and redo · 1440`

### İçerik ve eylemler

Composer’da hedef Goblin ve onaylı Knight yürüyüşünün seçili kaynak kareleri, rolleri ve hareket tarifi. Girdi seçimi 15.1 kapasite sözleşmesini izler. Sonuç ayrı goblin klibidir. Review’da kimlik ve hareket ayrı değerlendirilir, oynatma ve düzenleme için [12](12-clip-editor-and-sprite-sheet.md) kullanılır.

### Durumlar

İki girdi gönderilebilir. Tek görsellik oturumda onaylı karakter seçili gelir ve kullanıcı seçimi hareket karesine çevirebilir. Yalnız kare gönderilirken açıklama alanı karakterin görünümünü de ister. İncelemede kimlik ile hareket ayrı değerlendirilir. Hareket reddedildiğinde seçilen gerekçeler Generate taslağına taşınır. Paper'da seçimden sonraki tek görsel durumu, etkin Overlay, iki onayın tamamlandığı ekran, geri dönülen Generate taslağı ve dar pencere için ayrı 15.4 çizimi yoktur.

**İlgili ticket’lar** [34.01](../../../specs/mvp-02-godot-game-assets/34-animation-reskin/tickets/01-animation-reskinning.md) · [34.02](../../../specs/mvp-02-godot-game-assets/34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

**Spec** [30](../../../specs/mvp-02-godot-game-assets/30-reference-sets/spec.md) · [31](../../../specs/mvp-02-godot-game-assets/31-character-card/spec.md) · [32](../../../specs/mvp-02-godot-game-assets/32-direction-views/spec.md) · [33](../../../specs/mvp-02-godot-game-assets/33-multi-direction/spec.md) · [34](../../../specs/mvp-02-godot-game-assets/34-animation-reskin/spec.md)
