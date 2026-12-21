# 01 — Validate the Exported PNG

**What to build:** Onaylı Revision hedef ölçüyle yazılır ve çıkan PNG okunarak saydamlık ile pixel art için blok ve palet doğruluğu sınanır.

**Blocked by:**

- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [10.02 Scale by an Integer Factor](../../10-pixel-grid-scaling/tickets/02-scale-by-an-integer-factor.md) — RGBA değerlerini koruyan tam sayı ölçekleme.
- [11.02 Reopen an Exported PNG at Its Actual Size](../../11-real-size-view/tickets/02-reopen-an-exported-png-at-its-actual-size.md) — yeniden açılan PNG’nin çözülmüş gerçek ölçüsü.
- [08.02 Apply Palette Lock](../../08-palette-lock/tickets/02-apply-palette-lock.md) — seçili paletle doğrulanmış yerel PNG.

**Status:** completed — local acceptance verified (12 Dec 2026)

- [x] Son PNG'nin ölçüsü, piksel blokları, paleti ve saydamlığı dışa aktarımda kontrol edilir.
- [x] 32×32 ve tam sayı ölçeklemesiyle hazırlanmış 64×64 teslim dosyaları uygulamada yeniden açılır. PNG’den okunan boyut 1:1 görünümde doğrulanır. Palet kilidi açıkken saydam olmayan pikseller kayıtlı paletle karşılaştırılır.

**Doğrulama:** `d68c3a7` üzerinde Rust entegrasyonu, ortak TS–Rust sözleşmesi ve arka planda paketlenmiş macOS arm64 Playwright testi geçti. Test, PNG'leri 1:1 açtı ve 64×64 çıktının RGBA bloklarını 32×32 teslimle karşılaştırdı. Review düzeltmelerinden sonra (`660b4f7` üzeri) tam paketli koşuda 30 test geçti, 1 dev-only test atlandı. Hard link desteklemeyen exFAT disk görüntüsünde yeni export, üstüne yazma ve yeniden takma sonrası receipt kurtarma da doğrulandı.

[Phase Specification](../spec.md)

**Kesinti güvenliği:** Yeni teslimde son dosya adı yalnız atomik, üzerine yazmayan bir yayınla oluşturulur. macOS exFAT bu işlemi desteklemediğinde uygulama güvenli bir hedef seçilmesini ister. Açıkça doğrulanmış mevcut hedefi değiştirme ve eski receipt’leri okuma ayrı yollardır.
