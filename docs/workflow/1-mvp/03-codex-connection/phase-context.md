# Codex Bağlantısı ve Durum Kontrolü

Uygulama macOS’ta Codex kurulumunu, sürümünü, ChatGPT oturumunu ve görsel aracını denetler; her sorunlu durumda kullanıcıya uygulanabilir yönlendirme sunar. Ayrı GameArtCraft hesabı veya AI aboneliği yoktur.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

MVP’ye geçildiğinde ilk masaüstü akışı, kabul edilen Electron ile paketlenen React/TypeScript editörü, ayrı çalışan utilityProcess ve Rust çekirdeği sınırlarını kurar. Rust çekirdeği seçilen Codex erişim yolunun ve ürün işlerinin sahibi kalır; SDK seçilirse ince TypeScript işçi köprüsünden çağrılır. Renderer sandbox/context isolation, izinli preload ve oRPC/Zod/MessagePort ürün komutları üzerinden yerel süreç iletişimi korunur. İlgili Bun ve Cargo workspace, bağımlılık kilitleri, temel test ve macOS paket açılışı yalnız ihtiyaçları doğdukça hazırlanır; sonraki MVP 2 modülleri başlangıçta oluşturulmaz.

## Alt Fazlar

### Kurulum, Sürüm ve Oturum Tanılama

Mac'te kurulu CLI'nin sürümü ve erişilebilir konumu tanılanır; Finder'dan açılışta bulunmayan kurulum için kullanıcı yol seçebilir.

Kurulu değil, eski sürüm, API anahtarlı oturum ve süresi dolmuş giriş durumlarının her biri uygulanabilir mesajla ayrılır.

### ChatGPT Hesabıyla Giriş

Giriş kullanıcı tarafından kendi ChatGPT hesabıyla başlatılır; bağlantı için yeni bir GameArtCraft hesabı veya API anahtarı istenmez.

Oturum yoksa kullanıcı tarayıcıdan ChatGPT hesabıyla Codex oturumu açar.

### Görsel Aracı Doğrulama

Başarılı kimlik doğrulaması görsel aracının varlığını garanti etmez; araç desteklenmiyorsa üretim kullanılabilir gösterilmez.

Araç durumu önceden sorgulanabiliyorsa oturumda doğrulanır. Sorgulanamıyorsa kullanıcı ilk üretimle doğrulanacağını görür. İlk işin sonucu bağlantı durumunu günceller.

## Tamamlanma Ölçütleri

- Mac'te gerçek CLI kurulumlu ve hatalı durumlar denenir; kullanıcı doğru ChatGPT oturumuna ulaşabilir ve görsel aracının durumunu anlayabilir. Finder veya Dock'tan açıldığında gerekirse CLI konumu seçilebilir.

## Kapsam Sınırları

- PRD 0 olumlu geçilmeden geliştirilmez. API anahtarlı oturum kabul edilmez; ayrı hesap, kredi sistemi veya model sağlayıcı seçimi yoktur; AI kullanımı kullanıcının ChatGPT planındaki Codex limitlerinden ve varsa kredilerinden karşılanır.
