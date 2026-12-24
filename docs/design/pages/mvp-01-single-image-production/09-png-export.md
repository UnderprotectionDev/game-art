# 09 · PNG Export

Ortak: [DS](../design-system.md) · [Viewer](06-image-editor.md#061--ortak-görsel-inceleme) · [Asset Detail](08-library-and-asset-detail.md) · [Durumlar](10-shared-dialogs-and-states.md).

09.1, 09.2 ve 09.3 aynı seçili onaylı Revision için Export yüzeyinin hazırlık, doğrulama/sonuç ve açık yeniden teslim varyantlarıdır; üç bağımsız navigasyon ekranı değildir. 06.1 ortak viewer kullanılır.

| Ekran | Ne çizilir |
| --- | --- |
| 09.1 · Export PNG | Hızlı export yolu; tam sayfada seçili onaylı Revision, hedef yol, gerçek hazırlanan sonuç |
| 09.2 · Validation & receipt | Yazılan PNG decode/teknik sonuçlar, gerçek boyutla aç |
| 09.3 · Re-export | Önceki teslim ile yeni aktif Revision farkı |

## 09.1 · Export PNG

**Artboard’lar**

- [ ] `09.1 · Export · Knight R2 64x64 pixel art · 1440`
- [ ] `09.1 · Export · HD original size alpha · 1440`
- [ ] `09.1 · Export · HD 4K local resize prepared · 1440`

### Hızlı export yolu

**Karar (21 Aralık 2026):** [#139](https://github.com/UnderprotectionDev/game-art/issues/139) ile hızlı export yolu eklendi: Export PNG → Save → yazılmış ve doğrulanmış dosya → bildirim. Tam Export sayfası ayrıntılı inceleme ve hata durumu için kalır.

- Library inspector, Asset Detail, önceki Revision paneli ve onay başarısındaki Export PNG doğrudan native Save dialog'u açar. Save sonrasında dosya yazılır, diskten decode edilip doğrulanır ve receipt kaydedilir; ek onay istenmez. Save iptali hiçbir şey yazmaz ve hata göstermez.
- Yazım sürerken export düğmeleri devre dışıdır ama odağı korur; yazılan Revision'ın düğmesi "Writing PNG…" gösterir. Aynı anda tek export çalışır.
- Başarı bildirimi "Exported E-02" başlığını, dosya adını, okunan gerçek ölçüyü ve "verified" bilgisini taşır; yaklaşık 10 saniye kalır. Show in Finder dosyayı gösterir. View receipt, kullanıcı başka sekmede olsa da o receipt'i Library'de açar. Proje kapanınca bildirim de kapanır.
- Save dialog'u açılamazsa, yazım veya doğrulama başarısız olursa kullanıcı tam Export sayfasına düşer; sayfa hatayı ve Retry seçeneğini kendi yazım hatasıyla aynı biçimde gösterir.
- Inspector'daki Last export satırı seçili Revision'ın son export'unu, yoksa Asset'in son export'unu gösterir. Seçili Revision'ın son export'unun yerine yenisi yazılmadıysa "Export again to <dosya>" aynı yolu Save dialog'u olmadan yeniden yazar; dosya export'tan sonra değiştiyse önce değiştirme onayı istenir. Aynı eylem Asset Detail'deki export özetinde de vardır.

### Tam Export sayfası: içerik ve eylemler

Inspector ve Asset Detail'deki Review export ile veya başarısız hızlı export'tan giriş. Seçili A/R kimliği, Source ID/ölçü, Revision'ın hedef/gerçek ölçüsü, prepared görüntü (1:1 ve büyütme), alfa durumu, uygulanmış Palette Lock, pixel grid/scale veya HD resize bilgisi. Preparation kartı yapılanı yazar: "Grid 64×64 from 1234×1275 source"; tam sayı scale varsa grid ölçüsü ve "2×2 blocks" eklenir; ölçü değişmediyse kaynak ölçüsünün korunduğu yazılır. Kart Palette Lock açıkken de görünür. Yazmadan önce, yazarken ve yazım hatasında kontrol tablosu tek başlık satırıdır, boşalan alanı görüntü incelemesi kullanır; tablo receipt'te ve başarısız doğrulamada açılır. PNG formatı, dosya adı ve native Save dialog ile teslim yolu; var olan hedef dosyaya yazılacağı açık. Export PNG / Cancel; başka Revision seçilecekse önizleme ve doğrulama bağlamı birlikte değişir. Yalnız onaylı Revision'dan teslim; düzenleme, hedef ölçü ve yeni yerel dönüşüm gerektiğinde önce 06/07, sessizce farklı onaysız sonucu teslim etme. PNG'nin gerçek saydamlığı gösterilir; checkerboard teslim dosyasının parçası değildir. HD yerel hazırlanmış target native kaynak boyutu diye gösterilmez.

### Durumlar

- Onaylı Revision seçili, Native Save iptali, hedef geçersiz/yazma engeli; pixel art/HD hazırlanmış sonuç; hızlı export yazılıyor, başarı bildirimi, hatadan tam sayfaya geçiş.

**İlgili ticket’lar:** [15.02](../../../specs/mvp-01-single-image-production/15-palette-color-tools/tickets/02-create-a-local-color-variant.md) · [18.01](../../../specs/mvp-01-single-image-production/18-png-export/tickets/01-validate-the-exported-png.md) · [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md)

## 09.2 · Validation & receipt

**Artboard’lar**

- [ ] `09.2 · Export · Writing and validating · 1440`
- [ ] `09.2 · Export · Validated pixel art receipt · 1440`
- [ ] `09.2 · Export · Validated HD receipt · 1440`
- [ ] `09.2 · Export · Validation failed · 1440`
- [ ] `09.2 · Export · Reopen decoded PNG 1:1 · 1440`

### İçerik ve eylemler

Writing → yeniden decode/validation → başarı veya hata; UI seçili hedefi okunan ölçü sanmaz. Kanonik kontrol satırları pass/fail/not applicable + beklenen/gerçek değer, detay gerekirse açılır.

| Kontrol | Pixel art | HD |
| --- | --- | --- |
| Decode ve exact ölçü | Örn. 64×64 hedef = okunan 64×64 | Kaynak boyutu ya da exact 2048×2048 / 3840×2160 |
| Alpha | Gerçek saydamlık ve beklenen değer; RGBA adı yetmez | Kısmi alfa dahil gerçek doğrulama |
| Blok/grid | Uygulanan grid/2× scale için örn. 2×2 aynı RGBA blokları | Uygulanmadı/N/A |
| Palette | Lock seçildiyse saydam olmayan renklerin palette üyeliği | Kilit otomatik değil; açık seçilmediyse N/A |
| Aspect | Oran, padding/crop sonucu | Oran koruma ve açık contain/cover |

Receipt: E-02, kaynak A-01/R2, dosya yolu ve yazıldığı anda okunan gerçek ölçü, doğrulama sonucu (hash mevcutsa teknik detay); Show in Finder, Open PNG. Receipt geçmiş yazım sonucudur, yoldaki dosyanın sonsuza dek aynı kaldığı garantisi değildir. Yeniden açılan dosya güncel byte'lardan decode edilir. Yeniden açılan PNG 06.1 viewer'da Export file rolüyle, bağlı Source ölçüsü ve Revision Target ayrı, actual 64×64/1:1; 32×32 teslim için actual 32×32. Bilinen yeniden teslimde eski receipt'ten dosyayı açmak, o yoldaki yeni E-02 sonucunu açar; E-01/R1 önizlemesi gerekiyorsa korunmuş Revision'a git. Dosyanın kayıtla eşleşmesi doğrulanamıyorsa mevcut decode ölçüsü gösterilir, eski receipt'in doğrulaması güncel dosyaya taşınmaz. Yeniden açma yeni Candidate oluşturmayı gerektirmez (edit için ayrı Import). Kılıç ucu görsel olarak incelenebilir; teknik kontrol estetik onay değildir. Dosya/izin/yazım/decode/ölçü/palet/alfa hatasında başarı receipt'i yok, hata + Retry/hedef seç; önceki Revision değişmez. Kullanıcının seçici iptali başarısız teslim sayılmaz.

### Durumlar

- Writing, doğrulama pass/fail/N/A, receipt, yeniden decode edilmiş 1:1; mevcut dosya ile tarihsel receipt ayrı.

**İlgili ticket’lar:** [08.02](../../../specs/mvp-01-single-image-production/08-palette-lock/tickets/02-apply-palette-lock.md) · [10.02](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/tickets/02-scale-by-an-integer-factor.md) · [11.02](../../../specs/mvp-01-single-image-production/11-real-size-view/tickets/02-reopen-an-exported-png-at-its-actual-size.md) · [18.01](../../../specs/mvp-01-single-image-production/18-png-export/tickets/01-validate-the-exported-png.md) · [20.01](../../../specs/mvp-01-single-image-production/20-hd-art/tickets/01-hd-artwork-preparation.md) · [21.01](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md) · [21.03](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

## 09.3 · Re-export

**Artboard’lar**

- [ ] `09.3 · Export · Existing E-01 bound to R1 while R2 active · 1440`
- [ ] `09.3 · Export · Confirm replacing previous PNG · 1440`
- [ ] `09.3 · Export · E-01 historical receipt E-02 same path · 1440`

### İçerik ve eylemler

A-01/R2 onaylandığında E-01 hâlâ A-01/R1 ve 32×32 dosya; önceki teslim otomatik değişmez. Kullanıcının Re-export/Export PNG eylemi sonrası hangi Revision, hangi yol, eski teslim ve yeni ölçü karşılaştırması; mevcut yolu yeniden yazmak açık seçim/confirm (aynı Revision için 09.1'deki "Export again to <dosya>" eylemi de açık seçimdir), Cancel dokunmaz; ayrı dosya seçeneği native save ile. Başarılı yeniden doğrulamayla E-02, 64×64, R2 bağlı teslim. Aynı yol açık yeniden teslimle değiştirildiyse E-01'i R1'e bağlı önceki yazım kaydı, E-02'yi yeni teslim olarak göster ("Replaced by E-02 at this path"); E-01'in eski ölçülerini yoldaki yeni PNG'ye atama. Ayrı yola teslimde E-01 değişmez. Bu ilişki yalnız bilinen açık export işlemlerini anlatır, canlı dosya izleme veya Delivery Status kapsamı değildir. Native macOS Replace onayı yeterlidir, uygulama ikinci bir onay istemez. “Export again to” eyleminde onay yalnız hedef dosya son export’tan sonra değiştiyse istenir. "Yeni revizyon onaylandı" tostu "PNG güncellendi" değildir.

Export offline tam etkin; export UI, iş kuyruğuna AI Job eklemez. Proje yazma engeli mevcutsa eylem engelli. Batch export, naming template, Godot manifest/engine teslimi, otomatik delivery status yok.

### Durumlar

- R2 aktif/E-01 bağlı R1, replace confirm/Cancel, aynı yola E-02 başarılı veya yeni yol; önceki receipt geçmiş yazım.

**İlgili ticket’lar:** [18.02](../../../specs/mvp-01-single-image-production/18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md)

**Spec:** [18](../../../specs/mvp-01-single-image-production/18-png-export/spec.md) · [11](../../../specs/mvp-01-single-image-production/11-real-size-view/spec.md) · [08](../../../specs/mvp-01-single-image-production/08-palette-lock/spec.md) · [10](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/spec.md) · [13](../../../specs/mvp-01-single-image-production/13-candidate-approval/spec.md) · [20](../../../specs/mvp-01-single-image-production/20-hd-art/spec.md) · [21](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md).
