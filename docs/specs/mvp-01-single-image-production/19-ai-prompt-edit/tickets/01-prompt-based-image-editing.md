# 01 — Prompt-Based Image Editing

**What to build:** Kullanıcı onaylı görseli yazılı bir istekle AI'a düzenletir; sonuç onaylı revizyonu değiştirmeden yeni aday olur.

**Blocked by:**

- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [06.03 Generate a Candidate from a Reference](../../06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.
- [18.02 Keep Each Export Bound to Its Source Revision](../../18-png-export/tickets/02-keep-each-export-bound-to-its-source-revision.md) — kaynak revizyonuna bağlı bağımsız teslim.

**Status:** implemented — local acceptance verified, real-provider acceptance pending (12 Dec 2026)

- [x] Onaylı şövalyede kılıcı mavi yap tarifi uygulanır, ayrı Candidate elde edilir.
- [x] Kullanıcı onay vermedikçe önceki Revision ve teslim PNG'si değişmez.
- [x] Düzeltme onaylandığında aynı Asset kimliği altında yeni Revision etkinleşir.
- [ ] Gerçek sağlayıcıyla düzenlemenin kanıtı 21.03’ün şövalye senaryosundaki prompt, ayrı aday ve kaynak Revision üzerinden doğrulanır.
- [ ] Gerçek araç çıktı hash’i ve gönderilen referans kayda uyar; tam AI edit seçilmeyen pikselleri koruyor gibi gösterilmez.

## Yerel kabul kanıtı — 12 Aralık 2026

- [Rust entegrasyonu](../../../../../crates/core/tests/prompt_edit.rs) ve [paketli Electron senaryosu](../../../../../apps/desktop/tests/generation-jobs.e2e.test.ts) kontrollü sağlayıcıyla mavi kılıç Candidate'ını üretti. Tek gönderimde kullanılan onaylı PNG, prompt, ayrı Source ve çıktı hash'i Generation Record ile eşleşti.
- Önceki Revision ve teslim PNG'si onaydan önce ve sonra bayt düzeyinde korundu. Yeni Revision aynı Asset altında etkinleşti. Proje yeniden açıldığında düzeltme ilişkisi korundu. Önceki Revision karşılaştırılabiliyor ve yeni AI gönderimi aktif Revision gerektiriyor.
- `9a022d83` üzerinde macOS arm64'te `bun run verify`, `bun run package:smoke`, arka planda `bun run test:packaged --workers=2` ve `bun run knip` geçti. Paketli koşuda 31 test geçti ve yalnız geliştirme ortamına özgü test atlandı. Gerçek sağlayıcı görsel kabulü ile gerçek çıktı ve referans kanıtı [21.03](../../21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) kapsamında açık.

## Tech Stack doğrulaması — 14 Aralık 2026

- `a1118fb1`, Library'den AI Edit açılırken TanStack Form'un mevcut taslağını korur. Zod, taslağı geçici iş kimliği kullanmadan doğrular. Rust, onay kaydı okunamadığında `ARTIFACT_UNAVAILABLE` döndürür ve sağlayıcıya istek göndermez. [Tech Stack kararı](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri)
- macOS arm64'te `bun run verify`, `bun run package:smoke` ve arka planda `bun run test:packaged --workers=2` geçti. Paketli koşuda 31 test geçti ve geliştirme ortamına özgü bir test atlandı.
- Composer'da önceki Revision seçiliyse **Use active Revision** aynı Asset'in aktif Revision'ına geçer ve prompt'u korur. Kaynak seçici aktif ve önceki Revision'ları etiketler. RTL ve arka plandaki paketli şövalye testi, açık gönderime kadar yeni sağlayıcı çağrısı oluşmadığını doğruladı.

**Revizyondan açılan taslak:** Başlangıç sanat türü ve hedef ölçü seçilen Revision'ın Library Record'undan hazırlanır. Kaynak değiştiğinde gönderim yeni kayıt yüklenene kadar bekler. Yerel Composer testi HD'de grid kapalı gönderimi ve 64×64 pixel art hedefinin korunmasını sınar. Gerçek sağlayıcı kabulü açık. [Composer testi](../../../../../apps/desktop/tests/prompt-edit.test.tsx)

**Form taslağı regresyonu:** AI Edit kendi çıktı ve sanat yönü ayarlarını kullanır. Ortak prompt ile normal üretimin gönderilmemiş hedef, Style Profile ve Palette alanları formda korunur. Renderer testi AI Edit sonrasında önceki 128×128 hedefe ve prompt’a dönüşü sınar.

**Güncel durum (1 Ocak 2027):** Referans görselli bir Style Profile düzenlemede de kullanılabilir. Kuralları ve paleti uygulanır, görseli gönderilmez. [Ürün kararı](../../../../prd/decisions.md).

[Phase Specification](../spec.md)
