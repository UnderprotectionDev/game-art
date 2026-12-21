# 28 · External Archive

Ortak: [DS](../design-system.md) · [Library](../mvp-01-single-image-production/08-library-and-asset-detail.md) · [Asset Tasks](27-design-document-and-asset-tasks.md#272--asset-task-progress-and-fulfillment) · [Oynatıcı](../mvp-02-godot-game-assets/12-clip-editor-and-sprite-sheet.md#122--playback--loop-comparison). Harici arşiv klasörü yerinde kataloglanır, seçilen sürüm projeye alınır.

**Yüzey sınırı:** 28.1 arşiv bağlama ve katalog yüzeyidir; 28.2 bir ihtiyaç için arşiv adaylarını karşılaştırma ve seçileni içe alma akışıdır. Arşiv kaynakları Library ve Asset Tasks bağlamından incelenir; ortak oynatma deseni Clip Editor’den gelir. Kataloglama harici dosyaları taşımaz veya düzenlemez.

**Paper çizim durumu (21 Aralık 2026):** [28 · External Archive](https://app.paper.design/file/01MABXWSWE0SPN370TP5DVZF0F/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 28.1 · Link and browse an archive | Klasör bağlama, katalog, kaynak yolu ve erişilebilirlik |
| 28.2 · Compare and import a selected version | İki aday, oynatma, içe alma ve ihtiyaca bağlama |

## 28.1 · Link and browse an archive

**Artboard’lar**

- [ ] `28.1 · Archive · 600-item external folder catalog · 1440`
- [ ] `28.1 · Archive · Same clip names with different source paths · 1440`
- [ ] `28.1 · Archive · Disconnected disk after reopening · 1440`

### İçerik ve eylemler

Harici klasörü native seçiciyle bağla, kaynakları yerinde tara. Aynı adlı öğelerde göreli/gerçek kaynak yolu ve erişilebilirlik görünür. Kataloglama harici dosyaları taşımaz veya düzenlemez.

### Durumlar

Taranıyor, bağlı, bulunamayan klasör veya bağlantısı kopmuş kaynak.

**İlgili ticket’lar** [69.01](../../../specs/mvp-04-project-memory-and-library/69-archive-folder-linking/tickets/01-catalog-an-archive-in-place.md) · [69.02](../../../specs/mvp-04-project-memory-and-library/69-archive-folder-linking/tickets/02-import-the-selected-archive-version.md)

## 28.2 · Compare and import a selected version

**Artboard’lar**

- [ ] `28.2 · Archive Match · Two same-name walks with playback · 1440`
- [ ] `28.2 · Archive Match · Selected revision approved and linked to walk task · 1440`
- [ ] `28.2 · Archive Match · Offline imported walk, unavailable sibling and open attack · 1440`

### İçerik ve eylemler

Goblin yürüyüşü için iki arşiv adayını yol ve oynatmayla ayırt et. Yalnız seçilen sürümü projeye al ve kullanıcı onayından sonra uygun ihtiyaca bağla. Disk çıkarıldığında içe alınmış klip oynar; diğeri kaynak yoluyla erişilemez görünür. Saldırı ihtiyacı açık kalır.

### Durumlar

Önerilen eşleşme, içe alınmış ama inceleniyor, onaylı ve bağlı, dış kaynak erişilemez.

**İlgili ticket’lar** [69.02](../../../specs/mvp-04-project-memory-and-library/69-archive-folder-linking/tickets/02-import-the-selected-archive-version.md) · [70.01](../../../specs/mvp-04-project-memory-and-library/70-archive-task-match/tickets/01-fulfilling-asset-tasks-from-an-archive.md)

**Spec** [69](../../../specs/mvp-04-project-memory-and-library/69-archive-folder-linking/spec.md) · [70](../../../specs/mvp-04-project-memory-and-library/70-archive-task-match/spec.md)
