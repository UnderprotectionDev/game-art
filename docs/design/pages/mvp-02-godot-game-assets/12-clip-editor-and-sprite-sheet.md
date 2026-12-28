# 12 · Clip Editor & Sprite Sheet

Ortak: [DS](../design-system.md) · [Editor shell](../mvp-01-single-image-production/00-shared-shell.md#002--editor-shell) · [Viewer](../mvp-01-single-image-production/06-image-editor.md#061--ortak-görsel-inceleme) · [Onay](../mvp-01-single-image-production/07-approval.md) · [Durumlar](../mvp-01-single-image-production/10-shared-dialogs-and-states.md). Seçili klibin kareleri, oynatması, hizası ve paket önizlemesi.

**Yüzey sınırı:** 12.1–12.3 seçili klibin aynı editör bağlamının odaklarıdır (timeline, oynatma, hiza ve onay). 12.4 onaylı Revision’dan hazırlanan paket önizlemesidir; ayrı bir düzenleme ekranı değildir. 12.2 oynatıcısı 11.2 ve 15.3 tarafından da kullanılır; ikinci oynatıcı çizilmez. Godot teslimi 13’e aittir.

**Paper çizim durumu (27 Aralık 2026):** [12 · Clip Editor & Sprite Sheet](https://app.paper.design/file/01MABXD7T9975P82WJQWTJPVR7/Pa1) üzerinde 12.1–12.3 için 14, 12.4 için 4 ekran çizildi. İşaretli artboard’lar Paper’da vardır.

| Ekran | Ne çizilir |
| --- | --- |
| 12.1 · Timeline & onion skin | Kare sırası, süre, gizleme, onion skin |
| 12.2 · Playback & loop comparison | Aday döngüleri, son–ilk geçiş, takılma uyarısı |
| 12.3 · Alignment & clip approval | Pivot, ayak çizgisi, root offset, onay |
| 12.4 · Sprite sheet preview | Sabit hücre düzeni, görünür kareler, PNG |

## 12.1 · Timeline & onion skin

**Artboard’lar**

- [x] `12.1 · Timeline · Frame selection and reorder · 1440`
- [x] `12.1 · Timeline · Hidden frame and double contact duration · 1440`
- [x] `12.1 · Timeline · Previous and next onion skin · 1440`
- [x] `12.1 · Timeline · Playing · 1440`
- [x] `12.1 · Timeline · Invalid duration · 1440`

### İçerik ve eylemler

Canvas, Transport, Timeline ve seçili Frame inspector aynı klip konumuna bağlıdır. Kare seçme, sıralama, gizleme ve silme. Süreyi kare bazında düzenle. Önceki ve sonraki kareyi onion skin ile görünür kıl. Gizli kare şeritte ayırt edilir ve oynatma sırası ile teslimden çıkar. Basış için 160 ms, komşu kare için 80 ms örneği iki kat süreyi görünür kılar.

### Durumlar

Kare seçili, gizli veya süre değeri geçersiz. Sıra değiştirmek ve oynatmak için klavye rotası çizimde değerlendirilir. Kayıtlı girdilerle düzenleme ve oynatma çevrimdışı yapılabilir.

**İlgili ticket’lar** [23.01](../../../specs/mvp-02-godot-game-assets/23-clip-editing/tickets/01-select-reorder-and-hide-frames.md) · [23.02](../../../specs/mvp-02-godot-game-assets/23-clip-editing/tickets/02-edit-timing-with-the-timeline-and-onion-skinning.md)

## 12.2 · Playback & loop comparison

**Artboard’lar**

- [x] `12.2 · Playback · Three walk candidates · 1440`
- [x] `12.2 · Playback · Loop jump and intentional hold · 1440`
- [x] `12.2 · Playback · Working edit against R1 · 1440`

### İçerik ve eylemler

Aynı ölçekte üç yürüyüş adayını oynat. Son–ilk geçişi kare kare incele. Yerel ölçüm olası takılmanın yerini gösterir. Kullanıcı kasıtlı beklemeyi ve görünür sıçramayı karşılaştırıp klibi seçer. [11.2](11-animation-generation-and-review.md#112--clip-candidate-review) ve [15.3](15-references-and-character.md#153--direction-views-and-animations) aynı oynatıcıyı kullanır.

### Durumlar

Oynuyor/duraklatıldı, geçiş uyarısı ve kullanıcının seçimi. Uyarının metni ve yerleşimi çizimde denenir. Görsel karar kullanıcıya aittir.

**İlgili ticket** [23.03](../../../specs/mvp-02-godot-game-assets/23-clip-editing/tickets/03-play-and-compare-loops.md)

## 12.3 · Alignment & clip approval

**Artboard’lar**

- [x] `12.3 · Alignment · Walk pivot and ground baseline · 1440`
- [x] `12.3 · Alignment · Airborne root offset and clip bounds · 1440`
- [x] `12.3 · Approval · Saved clip revision and working edit · 1440`
- [x] `12.3 · Approval · R2 saved and reopened · 1440`
- [x] `12.3 · Approval · R2 could not be saved · 1440`
- [x] `12.3 · Exit · Last edit not saved · 1440`

### İçerik ve eylemler

Pivot, ayak çizgisi ve havadaki root offset ayrı kontrollerdir. Yere basan kareler ortak çizgiye oturur. Hava karesinin kasıtlı yüksekliği ve bütün kareleri kesmeden kapsayan ortak canvas gösterilir. Approval görünür kare sırası, süreleri ve pivotları yeni Revision’da sabitler. Kaydedilmiş klip aynı ayarlarla yeniden açılır. Sonraki düzenleme yeni onaya kadar önceki Revision’ı korur.

### Durumlar

Seçili kare, clipping riski, yerel değişiklik ve kayıtlı Revision. Kayıt hatası ve çıkış uyarısı ortak durumları kullanır.

Paper’da çizilmemiş durumlar uygulamanın mevcut bileşenleriyle çözüldü: ilk onay ve ad alanı, onay sürerken bekleme, kare silme onayı, klip yüklenirken ve okunamadığında gösterilen ekran, bir kez oynayan klip, ikiden az görünür kare, dar pencere ve Library’deki kayıtlı klipler listesi.

**İlgili ticket** [23.04](../../../specs/mvp-02-godot-game-assets/23-clip-editing/tickets/04-align-pivots-and-feet.md)

## 12.4 · Sprite sheet preview

**Artboard’lar**

- [x] `12.4 · Sprite Sheet · Visible frames and fixed cells · 1440`
- [x] `12.4 · Sprite Sheet · Prepared transparent PNG at 1× · 1440`
- [x] `12.4 · Sprite Sheet · PNG on light ground · 1440`
- [x] `12.4 · Sprite Sheet · Preparation failed · 1440`

**Ek giriş (27 Aralık 2026, ürün sahibi kararı):** Jobs ve Library'deki kayıtlı klip satırlarında **Sprite sheet** düğmesi bu önizlemeyi açar. Düğme uygulamadadır, Paper'da henüz çizilmedi.

### İçerik ve eylemler

Onaylı klibin kimliğini, sabit hücre düzenini, görünür kare sayısı/sırasını ve pivot hizasını göster. Gizlenen kare şeritte açıklanabilir, sheet hücresi almaz. Hazırlanan PNG’yi gerçek ölçekte ve saydamlık zemini üzerinde aç. Godot teslimi [13](13-godot-delivery.md) ile devam eder. [17](17-vfx.md) aynı paket önizlemesini kullanır.

### Durumlar

Onaylı girdi hazır, yeni çalışma düzenlemesi henüz onaylanmamış veya paket hazırlama hatası. Godot doğrulaması teslim yüzeyinde gösterilir.

**İlgili ticket’lar** [24.01](../../../specs/mvp-02-godot-game-assets/24-sprite-sheet/tickets/01-sprite-sheet-creation.md) · [26.01](../../../specs/mvp-02-godot-game-assets/26-godot-clip/tickets/01-godot-4-animation-delivery.md) · [39.03](../../../specs/mvp-02-godot-game-assets/39-vfx/tickets/03-check-color-fringing-and-transparency-on-two-backgrounds.md)

**Spec** [23](../../../specs/mvp-02-godot-game-assets/23-clip-editing/spec.md) · [24](../../../specs/mvp-02-godot-game-assets/24-sprite-sheet/spec.md)
