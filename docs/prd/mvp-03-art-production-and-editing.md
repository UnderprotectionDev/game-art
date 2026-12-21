# MVP 3 — Görsel üretim ve düzenleme

## Amaç

Karakter, çevre ve UI görselleri için üretim seçeneklerini genişletmek, yerel düzenleme araçlarıyla sonuçları hazırlamak ve teslimden önce kaliteyi denetlemek.

Başlangıç koşulu: [MVP 2 kabul kaydı (39.04)](../specs/mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

## Kapsam

Spec 40–66 bu MVP’nin kapsamıdır. [MVP 3 spec ve ticket klasörü](../specs/mvp-03-art-production-and-editing).

Yerel işleme, görsel üretimine ek olarak yerel işleme altyapısı gerektiren kapsamı gösterir. HD kapsamı ve yerel 2K/4K teslim korunur. Native 2K/4K üretim bir kabul koşulu değildir.

| Özellik | Kimlik | Not |
| --- | --- | --- |
| Konsept art ve key art | GEN-006 |  |
| Çevre ve arka plan | GEN-009 |  |
| Pixel font | GEN-011 | Yerel işleme |
| Aksesuar ve giysi katmanları | GEN-018 | Yerel işleme |
| Birinci şahıs el ve tutulan nesne | GEN-021 |  |
| Oda ve modüler bina kitleri | GEN-022 |  |
| Portre ve ifade seti | GEN-023 |  |
| Eskizden üretim | GEN-003 |  |
| Varyant ve reskin | GEN-014 |  |
| Paket üretimi | GEN-015 |  |
| Prompt iyileştirme ve istenmeyen öğeler | GEN-024 | İstenmeyen öğeler [prompta dönüştürülür](decisions.md) |
| Kalite seviyesi | GEN-025 | Native seçici kapalı; ayrı yerel iyileştirme |
| Eşya ve karakter birleştirme | GEN-027 |  |
| Aşamalı üretim | GEN-028 | Native partial kapalı; gerçek iş/araç olayları ve final |
| Hareket paketleri | ANI-017 |  |
| Videodan sprite sheet | ANI-018 |  |
| UI animasyonu | ANI-020 |  |
| Maskeli bölge düzenleme | EDIT-002 | Yerel birleştirme; native mask kapalı |
| Tuval genişletme | EDIT-004 |  |
| Katmanlara ayırma | EDIT-006 | Yerel işleme |
| AI ile büyütme | EDIT-009 |  |
| Işık değiştirme | EDIT-019 |  |
| Görseldeki metni düzenleme | EDIT-028 |  |
| Onarım ve gürültü temizleme | EDIT-030 |  |
| Sheet dilimleme | EDIT-011 |  |
| Parallax önizlemesinde tek katmanı değiştirme | EDIT-015 |  |
| Kalite kontrolü | EDIT-016 |  |
| Kontur, gölge ve dithering | EDIT-024 |  |
| Üretim presetleri | CTX-007 |  |
| Katmanlı teslim (PSD) | EXP-010 | Yerel işleme |
| Godot Parallax2D teslimi | EXP-005 | MVP 2’de kurulan Godot teslim yolunu kullanır. |

## Senaryo

1. Şövalyenin portre ve ifade setini, hizalı pelerinini, kılıç kompozisyonunu ve ayrı kış varyantını hazırla. Eskizden üretim ve kayıtlı preset ile yeni aday oluştur. UI klibini, yürüyüş ve saldırı hizasını ve videodan çıkarılan sprite sheet’i incele.
2. Konsept, arka plan, oda parçaları ve birinci şahıs el görselini doğrula. Türkçe dâhil eksik glifleri tamamla ve BMFont’u Godot’ta aç. Arka planın katmanlarından birini parallax önizlemesinde değiştir. Aynı Godot sahnesinde diğer katmanları koru ve düzenlenebilir PSD’yi aç.
3. Tuval, ışık, metin, büyütme ve onarım işlemlerini örnek adaylarda doğrula. Yerel maske seçim dışı RGBA’yı korur. Native kalite, maske ve ara görsel kontrolleri sağlayıcı desteği yokken kapalıdır. Ayrı yerel kalite iyileştirmesi, gerçek iş olayları ve açıkça başlatılan taslak/refine işlemleri doğrulanır.
4. Tek brief’ten paket üret. Düzensiz sheet’te kopuk parçayı konumunu koruyarak ayır, kontur, gölge ve dithering uygula. Boyut, alfa, grid, döngü ve eksik teslim durumlarını kalite kontrolünde incele.
5. Paketlenmiş uygulamada bu aşamanın yerel düzenleme, önizleme ve teslim araçlarını ağ ve Codex oturumu kapalıyken çalıştır. AI gönderim sayısı sıfırdır.

## Kabul

[MVP 3 kabul kaydı (66.02)](../specs/mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) bu aşamanın sonuçlarını ve kanıtlarını toplar.

## Sonraki aşama

[MVP 4 — Proje hafızası ve kütüphane](mvp-04-project-memory-and-library.md)
