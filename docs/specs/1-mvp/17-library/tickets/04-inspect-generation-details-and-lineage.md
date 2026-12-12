# 04 — Inspect Generation Details and Lineage

**What to build:** Kullanıcı prompt, ayarlar, kullanılan referans ve kaynak görselin ilişkisini inceleyerek yeni çalışmanın nereden geldiğini anlayabilir.

**Blocked by:**

- [17.02 Browse the Project Gallery](02-browse-the-project-gallery.md) — yeniden açılabilen proje galerisi.
- [13.03 Approve an Independent Variant as a Separate Asset](../../13-candidate-approval/tickets/03-approve-an-independent-variant-as-a-separate-asset.md) — kaynakla soy ilişkisi korunan ayrı Asset.

**Status:** completed

- [x] Seçilen asset'in prompt'u, ayarları ve kaynağı görünür.
- [x] Kaynak ilişkisi okunur: Source, kullanılan referans ve türetildiği önceki sonuç görünür.

## Yerel kabul

12 Aralık 2026, macOS arm64, ürün SHA `f212ba6`.

- Gizli paketli koşuda taşınan projedeki onaylı varyantın **Record** sekmesi, özgün prompt'u, ayarları, Source'u, önceki Candidate'ı ve doğrulanmış referansın kayıtlı görselini gösterdi. [Paketli Record testi](../../../../../apps/desktop/tests/library-record.e2e.test.ts)
- Rust entegrasyonu gerçek Source hash'ini, Palette Lock sonrası özgün PNG önizlemesini, kayıp medya durumunda kayıt erişimini ve TS–Rust sözleşmesini sınadı. [Kayıt ve Lineage entegrasyonu](../../../../../crates/core/tests/library_record.rs)

[Phase Specification](../spec.md)
