# 87 — AI Chat Assistant

## Problem Statement

Sohbette verdiğim tarifin hangi üretime dönüşeceğini göndermeden görmek istiyorum.

## Solution

Asistan sohbet isteğinden uygun reçetenin kısa formunu veya normal üretim ekranını doldurur; gönderilecek bağlamı görüp işi başlatan kullanıcıdır.

## User Stories

1. Oyun geliştiricisi olarak uygun reçetenin formunu doldurtmak istiyorum. Böylece gönderilecek girdileri inceleyebilirim.
2. Oyun geliştiricisi olarak normal üretim formuna geçmek istiyorum. Böylece reçete yokken de işi kendim başlatabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

### Fill In a Recipe Form

Goblin için de saldırı isteği doğru reçeteyi ve karakter alanını seçer, kullanıcının göndereceği bağlamı görünür kılar.

Uygun reçetenin kısa formu seçili girdilerle açılır ve iş kullanıcı başlatmadan gönderilmez.

### Fill In the Generation Form

Sandık açılması için uygun reçete yoksa normal form doldurulur; kullanıcı tarif, sandık referansı ve kuralları onaylayıp Başlat'a basmadan iş gönderilmez.

Uygun reçete yoksa üretim ekranı tarif, referans ve kurallarla dolu açılır.

## Testing Decisions

Aşağıdaki kullanıcı işlemlerini ilgili ticket’ların kabul ölçütleri ve MVP senaryosu üzerinden doğrula.

- Goblin saldırı isteği doğru formu doldurur; sandık açılma isteğinde uygun reçete yoksa normal üretim formu doldurulur. Her iki durumda da Başlat öncesi iş kaydında AI üretim isteği bulunmaz.

- Ayşe asistanın doldurduğu normal formdan sandık animasyonunu üretir. Beğendiği sonucu veren zinciri reçete olarak kaydeder ve adımlarını yeniden açar.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assistant` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Sohbet asistanı kullanıcı adına başlatmaz veya görünmez bağlam eklemez. Oyun geliştirme ajanı ya da plan onay sistemi değildir.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Fill In a Recipe Form](tickets/01-fill-in-a-recipe-form.md)
- [02 — Fill In the Generation Form](tickets/02-fill-in-the-generation-form.md)
