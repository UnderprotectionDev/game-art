# 01 — Create a Style Profile

**What to build:** Alevli gibi bir profil proje sanat yönünün yazılı kurallarını ve seçili görsellerini taşır; paletle ilişkisi isteğe bağlıdır.

**Blocked by:**

- [04.01 Create a Project in a Selected Folder](../../04-projects/tickets/01-create-a-project-in-a-selected-folder.md) — yazma sahipliğiyle açılan yerel proje ve proje dosyaları.
- [08.01 Save a Palette](../../08-palette-lock/tickets/01-save-a-palette.md) — projede kayıtlı palet.
- [08.02 Apply Palette Lock](../../08-palette-lock/tickets/02-apply-palette-lock.md) — Alevli profilinde seçilen palet kilidi.

**Status:** completed

- [x] Kurallar, palet seçimi ve referanslar bir adla saklanır.
- [x] “Alevli” profili 16 renklik kilitli palet ve pixel art sanat türüyle kaydedilir ve proje yeniden açıldığında seçilebilir.

**Yerel doğrulama (9 Aralık 2026, macOS arm64):** Rust `styles`, açık Project kimliğiyle tek isteğe bağlı Style Profile oluşturur. Ad, yazılı kurallar, Art Type, isteğe bağlı kayıtlı Palette UUID'si, Palette Lock ve isteğe bağlı doğrulanmış onaylı Revision kimliği `style-profile.json` içinde v1 olarak atomik kaydedilir. Kaydetme manifesti, Palette veya özgün Revision'ı değiştirmez; ikinci profil oluşturma ve mevcut dosyanın üzerine yazma reddedilir. MVP'nin tek Reference yolu kullanılır. `styles.saveStyleProfile` / `styles.getStyleProfile` ortak oRPC/Zod, worker ve napi-rs AsyncTask üzerinden Rust sahibine ulaşır. Art Direction yüzeyinde TanStack Form taslağı, Query kalıcı profil/palet ve mevcut Reference önizlemesini yönetir; kayıt sonrası ve yeniden açılışta Alevli profili aynı kimlikle seçime hazır görünür. Üretim işinde seçim/kapama 09.02'nin kapsamındadır; profil kaydı AI çağrısı yapmaz. [Yerel kayıt sınırı](../../../../tech-stack.md#yerel-veri-ve-arka-plan-işleri).

Rust entegrasyon testleri (3/3) isimli kilitli 16 renkli Palette, pixel art, kurallar ve SHA-256 ile sabitlenmiş Reference'ı klasör taşınıp yeniden açıldığında kurtardı; yanlış proje/palet/referans, boş ad, paletsiz kilit, ikinci kayıt isteği ve mevcut kullanıcı dosyasının korunması sınandı. TS/Rust ortak sözleşme fixture'ı, renderer çevrimdışı klavye ile kaydetme ve yeniden okuma, hata halinde taslağın korunması ve iptal doğrulandı. Unsigned paketlenmiş Electron'da yalnız native klasör seçicisi taklit edilerek Alevli, 16 renkli Ember 16, Palette Lock ve onaylı Revision gerçek core ile kaydedildi; klasör taşınıp renderer yeniden yüklenince aynı profil, 16 renk, kurallar, sanat türü ve Reference önizlemesi tekrar görünür oldu. Manifest, Palette, profil, Revision PNG ve Generation Record byte'ları korunmuştu; Axe ihlali ve sağlayıcı çağrısı yoktu.

`bun run verify` (112 Vitest, 25 report, Rust workspace ve Clippy), `bun run package:smoke`, `bun run test:packaged` (13 geçti, 1 dev-only atlandı), `bun run knip` (mevcut yapılandırma önerileri), yerel migrations ve `bun run workflow:lint` geçti. Mevcut Palette Lock paket testi, yeni Profile Palette Lock kontrolünden ayrılması için tam erişilebilir adla seçimi sınar. Fiziksel native seçici, Windows, hosted CI ve imzalı dağıtım doğrulanmadı; gerçek AI çağrısı yapılmadı.

**Son entegrasyon doğrulaması (9 Aralık 2026, macOS arm64):** Ürün kodu `4d6a711af3ac7d1dfbf91e8685e1c7d37fa26fb8` üzerinde entegrasyon dalında `bun run verify` (115 Vitest, 25 report, Rust workspace ve Clippy), `bun run package:smoke`, `bun run test:packaged` (14 geçti, 1 dev-only atlandı), `bun run test:electron` (15/15), `bun run knip`, yerel migration, job-recovery ve pixel-regression komutları ile `bun run workflow:lint` tekrar geçti. Her iki ticket'ın yerel kabul senaryosu aynı unsigned paket üzerinde doğrulandı. Standards ve Spec incelemelerindeki bulgular düzeltildi; gerçek AI çağrısı veya dağıtım yapılmadı. Sonraki commit yalnız doğrulama kaydını içerir.

**UI iyileştirmesi (9 Aralık 2026):** Açık Project kabuğu artık açıkça ayrılmış Library, Art Direction, Generate & Jobs ve AI Connection çalışma alanları sunar. Art Direction, geniş pencerede Style Profile oluşturma ve Palette kartlarını yan yana, dar pencerede profil önce gelecek şekilde yerleştirir. Kayıtlı profil varsa oluşturma formu yerine kayıt ve üretimde seçim yönlendirmesi görünür. Ortak Base UI Tabs bileşeninin klavye gezinmesi ve `keepMounted` API'si kullanılır; mevcut TanStack Form taslakları ve Query okumaları korunur, yeni domain state veya bağımlılık eklenmez. Üretim ile iş takibi mevcut ilişkili çalışma yüzeyinde kalır. Son paketli kabulde Library'de profil formunun görünmediği, klavye ile Art Direction'a geçiş, profil adının görünmesi, sekmeler arası kaydedilmemiş taslak, 700 px genişlikte yatay taşma olmaması ve Axe doğrulandı. `bun run verify`, `bun run package:smoke`, `bun run test:packaged` (14 geçti, 1 dev-only atlandı), `bun run test:electron` (15/15) ve `bun run knip` geçti. [Ekran sınırı](../../../../design/pages/1-mvp/03-art-direction.md).

[Phase Specification](../spec.md)
