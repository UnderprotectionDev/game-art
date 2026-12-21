# 31 · Library History & Reuse

Ortak: [DS](../design-system.md) · [Library ve Asset Detail](../mvp-01-single-image-production/08-library-and-asset-detail.md). Asset sürüm geçmişi, Trash ve projeler arası kullanım.

**Yüzey sınırı:** 31.1 sürüm geçmişi, 31.2 Trash, 31.3 projeler arası bağlı Asset görünümüdür. Üçü de Library ve Asset Detail’in taşıdığı kalıcı kimlikleri, seçili Revision’ı ve bağlı proje bağlamını kullanır. Asset projeler arasında kopyalanmaz; her proje kendi seçili Revision’ını tutar.

**Paper çizim durumu (21 Aralık 2026):** [31 · Library History & Reuse](https://app.paper.design/file/01MABXWYZZ9ZAV6301V1H9PBM8/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 31.1 · Version history | Revision karşılaştırma, etkin Revision seçimi |
| 31.2 · Trash and restore | Silinen öğe, geri yükleme sonucu |
| 31.3 · Use across projects | Projeye göre seçili Revision, açık yükseltme |

## 31.1 · Version history

**Artboard’lar**

- [ ] `31.1 · Asset History · Knight revisions compared · 1440`
- [ ] `31.1 · Asset History · Earlier revision selected after reopening · 1440`

### İçerik ve eylemler

Onaylı Revision’ları görsel ve kimlikle karşılaştır, aynı Asset’in önceki Revision’ını etkin seç. Revizyon içerikleri değişmez. Kaydedilmiş etkin seçim yeniden açılabilir. Mevcut teslim kayıtları önceki teslimin kaynak Revision’ına bağlı kalır. Dosya ancak açık yeniden teslimle güncellenir.

### Durumlar

Mevcut ve önceki Revision, açık geri dönme eylemi, kayıt hatası.

**İlgili ticket** [76.01](../../../specs/mvp-04-project-memory-and-library/76-version-history/tickets/01-version-history.md)

## 31.2 · Trash and restore

**Artboard’lar**

- [ ] `31.2 · Trash · Deleted library item · 1440`
- [ ] `31.2 · Trash · Restored item visible in library · 1440`

### İçerik ve eylemler

Silinen öğe geri getirilebilir durumda görünür. Geri yüklemeden sonra Library’ye dön ve dosyayı aç. Proje yeniden açıldığında geri yüklenen öğe erişilebilir kalır.

### Durumlar

Çöp kutusu boş, öğe seçili veya geri yükleme sonucu.

**İlgili ticket** [77.01](../../../specs/mvp-04-project-memory-and-library/77-trash/tickets/01-trash.md)

## 31.3 · Use across projects

**Artboard’lar**

- [ ] `31.3 · Linked Asset · Red Potion pinned differently in two projects · 1440`
- [ ] `31.3 · Linked Asset · Explicit upgrade and unavailable source · 1440`

### İçerik ve eylemler

Kopyasız Asset bağlantısı her projede seçili Revision’ı tutar. Birinci projedeki düzeltme ikinci projenin seçimini değiştirmez. Kullanıcı ikinci projede daha yeni onaylı Revision’ı karşılaştırıp açıkça seçebilir. Kaynak erişilemezse kimlik ve seçim kayıtlı kalır.

### Durumlar

Güncelleme mevcut, seçili eski Revision veya erişilemeyen bağlı kaynak.

**İlgili ticket** [78.01](../../../specs/mvp-04-project-memory-and-library/78-cross-project-assets/tickets/01-using-assets-across-projects.md)

**Spec** [76](../../../specs/mvp-04-project-memory-and-library/76-version-history/spec.md) · [77](../../../specs/mvp-04-project-memory-and-library/77-trash/spec.md) · [78](../../../specs/mvp-04-project-memory-and-library/78-cross-project-assets/spec.md)
