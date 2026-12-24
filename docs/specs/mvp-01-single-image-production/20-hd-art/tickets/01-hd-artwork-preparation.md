# 01 — HD Artwork Preparation

**What to build:** HD sanat türünde üretim, saydamlaştırma, temizlik ve teslim boyunca pixel art grid'i, tam sayı blokları ve palet kilidi kendiliğinden uygulanmaz; kaynak ve hedef ölçü ayrı görünür. Seçilen ölçü ve saydamlık teslim PNG’sinde doğrulanır.

**Blocked by:**

- [09.02 Select or Disable a Style Profile](../../09-style-profile/tickets/02-select-or-disable-a-style-profile.md) — seçili profil veya profil kapalıyken üretim.
- [14.02 Adjust the Alpha Threshold from the Preserved Source](../../14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) — eşik öncesi kaynaktan düzeltilmiş saydamlık.
- [16.01 Manual Cleanup](../../16-manual-cleanup/tickets/01-manual-cleanup.md) — silgi ve geri alma ile temizlenmiş aday.
- [18.01 Validate the Exported PNG](../../18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.

**Status:** completed — local acceptance verified (14 Dec 2026)

- [x] Profil kapalıyken HD karakter üretilip saydamlaştırılır, silgiyle düzeltilir ve seçilen hedef ölçüde şeffaf PNG alınır.
- [x] Önceki pixel art palet kilidi veya tam sayı blokları görünmez.
- [x] Kaynak ölçüsü hedef olarak seçildiğinde teslim edilen şeffaf PNG özgün genişlik ve yükseklikte yeniden açılır.
- [x] HD kaynak ölçüsünü teslim ölçüsünden ayrı göster; en-boy oranı, alfa ve tam hedef ölçüyü doğrula. Büyütme kullanılmışsa yerel işlem olarak işaretle, native detay garantisi verme.
- [x] 2048×2048 ve 3840×2160 teslim profilleri exact PNG ölçüsü, kaynak ölçüsü, oran ve alpha açısından doğrulanır; yerel büyütme kaynak üretim çözünürlüğü olarak raporlanmaz.

## Yerel teslim ve doğrulama — 14 Aralık 2026

- Üretimden gelen HD Candidate aynı Source altında kademeli alfa, silgi, yerel ölçü hazırlığı ve onaydan geçer. **Source size**, 2K, 4K ve özel ölçü desteklenir. Contain saydam padding kullanır. Cover ortadan kırpmayı açık seçimle uygular. Source Size, Target Size ve decode edilen Actual Size ayrı gösterilir.
- Rust `editing` uygunluğu, oranı, premultiplied alfa örneklemesini ve açıkça seçilen Palette Lock’u yönetir. `storage/project_files` değişmez Source ve Candidate lineage’ını doğrular, `hdResize` v1 tarifini PNG ile atomik yayımlar. `assets` onayı güncel Candidate’a bağlar, `exports` Revision PNG’sini ölçü, alfa ve varsa palet açısından yeniden okur. Mevcut `image/png`, Project lease, oRPC/Zod ve napi-rs AsyncTask kullanıldı. TanStack Form seçimi, Query kaydedilmiş sonucu, ortak Canvas 2D görüntüleyici önizlemeyi taşır. Yeniden boyutlandırma için yeni bağımlılık eklenmedi.
- `d7653b1e` macOS arm64 koşusunda `bun run verify`, `bun run workflow:lint`, `bun run knip` ve `bun run package:smoke` geçti. Rust ve ortak sözleşme testleri, Source size, 2048×2048 contain, 3840×2160 cover, 16 bit alfa ve açık Palette Lock ile PNG teslimini sınadı. `pixel-regression` yeni Rust senaryosunu içerir.
- Arka planda çalışan paketli Playwright koşusunda sahte sağlayıcıyla Style Profile Off → saydamlık → silgi → 1:1 hazırlık → onay → 4K PNG yazma ve yeniden açma geçti. Source baytları, PNG’nin kademeli alfası ve önceki pixel art tercihlerinin ayrıldığı doğrulandı. Gerçek sağlayıcı ve imzalı dağıtım çalıştırılmadı.
- 14.02’nin doğrulanmış yerel alfa yolu kullanıldı. 14.01 ve 14.03’ün açık arka plan ayırma kalite kriterleri kendi ticket’larında izlenir.
- **Opak HD görsel:** Yerel araç yalnız var olan alfayı korur. Tamamen opak bir HD PNG’yi saydamlaştırmaz ve bunu desteklenmeyen profil olarak bildirir. Kullanıcı silgiyi elle kullanır veya yeni bir AI isteği başlatır. Opak yumuşak kenarların otomatik ayrılması [açık karardır](../../../../prd/open-decisions.md#teknik).
- **Güncel durum (24 Aralık 2026, #160):** HD size seçimini artık TanStack Form değil editör Store’u tutar.

### Jobs gezinme düzeltmesi — 14 Aralık 2026

Daha önce **Review candidates** ile açılan iş, doğrudan **Jobs** sekmesine dönüldüğünde tekrar odağa alınıyor ve yeni HD işi görünür alanın dışında kalıyordu. İnceleme isteği bir kez tüketilir. Sekmeden girişte kuyruk en yeni işten başlar. Paketli regresyon, önce eski pixel art işini inceleyip sonra yeni HD işini açtığında yeni iş başlığının görünür alanda olduğunu ve mevcut Candidate ile 4K teslimin tamamlandığını doğrular.

**Güncel durum (24 Aralık 2026, #154):** Jobs içinde açık bir editör varsa sekmeye dönüş aynı editörü gösterir. Kuyruk, editörden çıkınca görünür.

Jobs kartı içerik yüksekliğini korur ve çalışma alanı kaydırmayı üstlenir. 1155 × 797 pencereyle yapılan paketli regresyonda, arka plan sonucu geldikten sonra fare tekerleği **Manual cleanup** düğmesini görünür alana getirdi ve **Page Down** çalışma alanını kaydırdı.

**Revision'ı tekrar düzenleme:** Library'den açılan Revision'ın araçları kayıtlı HD hazırlama bilgisine göre seçilir. Paketli test 160×160'a büyütülmüş pixel art'ı tekrar açıp pixel art araçlarının kullanılabilirliğini doğrular. [Paketli düzenleme testi](../../../../../apps/desktop/tests/correction-approval.e2e.test.ts)

### Büyük görseller — 24 Aralık 2026 (#170)

4096×2304 ve 4096×4096 girdilerde alfa koruma ve HD boyutlandırma çalışır. Bütçeyi aşan birleşim **HD size** içinde gönderimden önce bildirilir. Sınırlar ve bellek ölçümü [Tech Stack kaydındadır](../../../../tech-stack.md#buyuk-gorsel-butcesi).

[Phase Specification](../spec.md)
