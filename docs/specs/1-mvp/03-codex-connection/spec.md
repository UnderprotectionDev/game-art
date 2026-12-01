# 03 — Codex Connection and Status Checks

## Problem Statement

Finder’dan açılan uygulamada başarısız bir AI bağlantısının nedeni belirsiz kalabilir.

## Solution

Uygulama macOS’ta Codex kurulumunu, sürümünü, ChatGPT oturumunu ve görsel aracını denetler; her sorunlu durumda kullanıcıya uygulanabilir yönlendirme sunar. Ayrı GameArtCraft hesabı veya AI aboneliği yoktur.

## User Stories

1. Oyun geliştiricisi olarak kurulumu ve sürümü tanılamak istiyorum. Böylece gerekirse doğru CLI konumunu seçebilirim.
2. Oyun geliştiricisi olarak ChatGPT oturumu açmak istiyorum. Böylece kendi planımla çalışabilirim.
3. Oyun geliştiricisi olarak görsel aracının durumunu görmek istiyorum. Böylece üretime başlayıp başlayamayacağımı anlayabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

MVP’ye geçildiğinde ilk masaüstü akışı, kabul edilen Electron ile paketlenen React/TypeScript editörü, ayrı çalışan utilityProcess ve Rust çekirdeği sınırlarını kurar. Rust çekirdeği seçilen Codex erişim yolunun ve ürün işlerinin sahibi kalır; SDK seçilirse ince TypeScript işçi köprüsünden çağrılır. Renderer sandbox/context isolation, izinli preload ve oRPC/Zod/MessagePort ürün komutları üzerinden yerel süreç iletişimi korunur. İlgili Bun ve Cargo workspace, bağımlılık kilitleri, temel test ve macOS paket açılışı yalnız ihtiyaçları doğdukça hazırlanır; sonraki MVP 2 modülleri başlangıçta oluşturulmaz.

### Diagnose Installation, Version, and Session Issues

Mac'te kurulu CLI'nin sürümü ve erişilebilir konumu tanılanır; Finder'dan açılışta bulunmayan kurulum için kullanıcı yol seçebilir.

Kurulu değil, eski sürüm, API anahtarlı oturum ve süresi dolmuş giriş durumlarının her biri uygulanabilir mesajla ayrılır.

### Sign In with ChatGPT

Giriş kullanıcı tarafından kendi ChatGPT hesabıyla başlatılır; bağlantı için yeni bir GameArtCraft hesabı veya API anahtarı istenmez.

Oturum yoksa kullanıcı tarayıcıdan ChatGPT hesabıyla Codex oturumu açar.

### Verify Image Tool Availability

Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır. Sorgulanamıyorsa kullanıcı ilk üretimle doğrulanacağını görür. İlk işin sonucu bağlantı durumunu günceller.

### Desktop Walking Skeleton

Depo henüz boş olduğu için ilk MVP dilimi uçtan uca iskelettir: Electron main, sandbox renderer ve preload, utilityProcess işçisi, napi-rs ile Rust çekirdeği ve oRPC MessagePort üzerinden tek bir gidiş-dönüş komutu. `verify` komutu, ana CI işleri ve imzasız paket duman testi bu dilimde kurulur; imzalı/notarize dağıtım 21.03’te doğrulanır. Diğer bütün MVP ticket’ları bu iskeletin üzerine kurulur.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Mac'te gerçek CLI kurulumlu ve hatalı durumlar denenir; kullanıcı doğru ChatGPT oturumuna ulaşabilir ve görsel aracının durumunu anlayabilir. Finder veya Dock'tan açıldığında gerekirse CLI konumu seçilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation/providers` (Codex durum tanılama) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada çekirdekle gidiş-dönüş ve işçinin yeniden başlatılması.
- Manuel kanıt: ticket’larda gerçek sistemde yapılması istenen denemeler. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Native bağımlılık, Electron, paketleme veya süreç köprüsü değiştiğinde `ci.yml / package-smoke` çalışır. Yayın öncesinde zorunludur.
- Önceki altyapı: test altyapısı 03.04 iskeletiyle ilk kez kurulur.

## Out of Scope

- PRD 0 olumlu geçilmeden geliştirilmez. API anahtarlı oturum kabul edilmez; ayrı hesap, kredi sistemi veya model sağlayıcı seçimi yoktur; AI kullanımı kullanıcının ChatGPT planındaki Codex limitlerinden ve varsa kredilerinden karşılanır.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/03-codex-connection/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Diagnose Installation, Version, and Session Issues](tickets/01-diagnose-installation-version-and-session-issues.md)
- [02 — Sign In with ChatGPT](tickets/02-sign-in-with-chatgpt.md)
- [03 — Verify Image Tool Availability](tickets/03-verify-image-tool-availability.md)
- [04 — Desktop Walking Skeleton](tickets/04-desktop-walking-skeleton.md)
