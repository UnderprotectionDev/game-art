# 03 · Art Direction

Paper: [Game Art Craft · 03 Art Direction](https://app.paper.design/file/01M8Y5TW85Q6EN74NFVMFDD353/p-1-0) — 1440 × 900, altı ürün durumu ve bir kabuk yerleşim şablonu.

Ortak: [DS](../design-system.md) · [Shell](00-shared-shell.md) · [Durumlar](10-shared-dialogs-and-states.md).

**Yüzey sınırı:** Palette ve Style Profile aynı proje sanat yönü alanında ilişkili düzenleme gruplarıdır. Kayıtlı palet tek kimlikle 04.1 ve 06.5’te seçilir; kilitleme ve renk eşleme için ikinci bir palet yönetim ekranı oluşturulmaz.

| Ekran | Ne çizilir |
| --- | --- |
| 03.1 · Palette | Kayıtlı renk kümesi, seçim, kaydet |
| 03.2 · Style Profile | İsteğe bağlı yazılı kurallar, sanat türü, referans, palet |

## 03.1 · Palette

**Artboard’lar**

- [ ] `03.1 · Palette · Empty · 1440`
- [ ] `03.1 · Palette · Creating Ember 16 · 1440`
- [ ] `03.1 · Palette · Saved and selectable · 1440`

### İçerik ve eylemler

Ad, renk kümesi, swatch + hex değeri, renk sayısı. Öneri: renk ekle/çıkar ve renk seçici/sayısal giriş, Save; kayıtlı paleti seçme. Örnek Ember 16, yeniden açıldığında aynı renkler. Palette seçimi tek başına teknik kilit değildir. Palette Lock açık/kapalı etkisi, üretimde 04 ve yerel düzenlemede 06.5; onay/teslim doğrulaması 07/09. Swatch renk kümesi ve UI token'ları alakasızdır.

### Durumlar

Boş kayıt, düzenlenen renkler, geçersiz değer/boş gerekli alan, Save pending/failed/saved, yeniden açılmış kayıt. Yerel proje yazma engeli dışında AI bağlantısına bağlı değil. Kesin renk seçici davranışı Paper kararı; palet dosya formatı veya çoklu profil yönetimi eklenmez.

Asset detayındaki Palette kartında **New palette…** görselin renkleri ve Asset adıyla yeni bir taslak açar. Başka bir palet taslağı açıksa ona dokunulmaz ve kullanıcıya önce onu bitirmesi söylenir.

**İlgili ticket’lar:** [08.01](../../../specs/mvp-01-single-image-production/08-palette-lock/tickets/01-save-a-palette.md) · [09.01](../../../specs/mvp-01-single-image-production/09-style-profile/tickets/01-create-a-style-profile.md)

## 03.2 · Style Profile

**Artboard’lar**

- [ ] `03.2 · Style Profile · None · 1440`
- [ ] `03.2 · Style Profile · Alevli editing · 1440`
- [ ] `03.2 · Style Profile · Saved · 1440`

### İçerik ve eylemler

Ad (Alevli), yazılı kurallar, sanat türü (Pixel art), isteğe bağlı Palette (Ember 16) ve Palette Lock, görsel referans(lar) thumbnail ve seçilen kimlik. Save/Cancel; boş profil zorunlu doldurulmaz. Profilin kaydedilmesi AI çağrısı değil. Profilin per-job etkinliği [04.1](04-generation-composer.md#041--generate-composer) üzerinde seçilir; Off kaydı silmez ve o işe hiçbir profil kuralı, referansı, paleti veya kilidi gitmez. Profil bağlamından ayrı açık kullanıcı seçimi ayrı gösterilir. İkisi aynı işte seçiliyse MVP'nin tek gönderilecek referansına ilişkin seçim/öncelik kuralı 04.1 ile birlikte Paper’da tasarlanır; 04.1 fiili girdiyi gösterir.

### Durumlar

Palet seçilmemiş, referans seçilmemiş, görüntü erişilemez, uzun kural metni, validation/save failed. MVP'de tek isteğe bağlı Style Profile yüzeyi; bağımsız Palette kullanılabilir. Referans setleri MVP 2, çoklu stil profili yönetimi ve tema atamaları MVP 4 kapsamındadır. Model eğitimi kapsam dışıdır. HD'de pixel art kilidi kendiliğinden taşınmaz.

**İlgili ticket’lar:** [09.01](../../../specs/mvp-01-single-image-production/09-style-profile/tickets/01-create-a-style-profile.md)

**Spec:** [08-palette-lock](../../../specs/mvp-01-single-image-production/08-palette-lock/spec.md) · [09-style-profile](../../../specs/mvp-01-single-image-production/09-style-profile/spec.md) · [20-hd-art](../../../specs/mvp-01-single-image-production/20-hd-art/spec.md).


## Paper uygulaması (12 Aralık 2026)

Base artboard kullanıcıya açılacak ayrı bir boş ekran değil, altı ürün durumunun ortak ölçü sözleşmesidir: 52 px üst bar, 220 px sidebar, 30 px status bar, 32 px yatay içerik boşluğu, 110/112 px record header, 72/213 px ayrılmış dock. Renk ızgarası genişte sekiz sütun; profil stage 760 px ve kurallar kolonu 376 px. Dar pencerede içerik/dock ayrı kayar, kayıt eylemleri korunur.

Kayıtlı Palette ve Style Profile alanları düzenlenebilir. Save, mevcut UUID ile proje kaydını günceller; Cancel, kayıtlı değerleri geri getirir. Palette swatch seçimi renk düzenleyicisini, Replace ve Remove onaylı Revision seçimini açar. Stil kurallarının 22 px satır yüksekliği ve 8 px paragraf aralığı düzenleme sırasında da korunur. Pixel art referansı Paper'daki 352 px karede, thumbnail'ler 66 px karede çizilir. HD önizlemesi görüntü oranını korur.

Görsel karşılaştırmada gerçek PNG ölçüsü, Project yolu, UUID, kural karakter sayısı, bağlantı durumu ve mevcut Job journal kullanılır. Paper örneği 32 × 32 gösterir; orijinal PNG fill'i 360 × 384 boyutundadır. Profil ile üretilmiş onaylı sonuçlar mevcutsa şerit Made with başlığını gösterir. Çevrimdışı içe aktarma senaryosunda Approved assets başlığı kullanılır.

[Görsel senaryo testi](../../../../apps/desktop/tests/art-direction-visual.e2e.test.ts) orijinal Paper PNG fill'lerinden geçici Project fixture'ları oluşturur; gerçek Electron, worker, oRPC ve Rust üzerinden kaydedip tüm altı durumu 1440 × 900'de yakalar. Yerel ekran görüntüsü ve karşılaştırma çıktısı için `GAC_PAPER_EVIDENCE_DIR` kullanılabilir. Ayrıntılı sorumluluk sınırı: [Tech Stack](../../../tech-stack.md#editör-durum-ve-görüntü-işleme).

Referans kartlarında ad görünür. Rename, seçili onaylı Revision için Style Profile ile kaydedilecek adı düzenler. Ad boşsa anlamlı dosya adı veya kısa Asset ve Revision kimlikleri kullanılır. Palet değişiminde önceki ve seçilen Palette, kaydın yeni işlere etkisi ve Palette Lock durumu profil özetinde görünür.
