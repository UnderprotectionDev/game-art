# 58 — Masked Region Editing

## Problem Statement

Bölgesel AI düzenlemesinin seçim dışındaki pikselleri değiştirmesi onaylı görseli bozabilir.

## Solution

App-server native maske desteklemiyor; native kontrol kullanılamaz gösterilir. Tam görsel prompt edit ayrı sunulur; hizalanmış adayla seçim içini birleştiren yerel maske işlemi ve RGB-only gradyan düzeltmesi ayrı özellik olarak uygulanır. Seçim dışı RGBA birebir korunur; seçim içi semantik/hizalama onay ister.

## User Stories

1. Oyun geliştiricisi olarak bölge seçip hizalanmış adaydan yalnız seçimi birleştirmek istiyorum. Böylece kaynağın kalan piksellerini koruyabilirim.
2. Oyun geliştiricisi olarak desteğin durumunu görmek istiyorum. Böylece tam görsel işleminin sınırlarını bilebilirim.

## Implementation Decisions

Bu yetenek MVP 3 kapsamındadır.

App-server native mask alanı sunmaz. Yerel işlemde aday kaynak koordinatlarına, korunacak bölgenin premultiplied RGBA uyumuna göre kontrollü konum/ölçek dönüşümüyle hizalanır; kaynak yeniden örneklenmez; seçim dışı RGBA birebir korunur. RGB-only profilde alfa değişmez, yetersiz aday örtüsü/uyumsuz hizalama reddedilir. Kaynak ve aday ayrı, maske ve uygulanan dönüşüm sürümlü kaydedilir; dönüşüm dış bölgeyi değiştiremez. Kullanıcı seçim içinde sonucu onaylar; native maske diye etiketlenmez.

Yerel maske ikili seçim veya seçim içinde yumuşak geçiş ağırlığı taşır. Hizalanmış adayın seçili RGB değerleri, gerektiğinde kaynak kenar koşullarına bağlı screened gradient düzeltmesiyle birleştirilir; maskenin dışında kaynak RGBA aynen kopyalanır. RGB-only profili opak seçime sınırlıdır; alfa ve kaynak silueti değişmez. Geometri/semantik kullanıcı onayı ister.

## Testing Decisions

32×32 miğfer örneğinde seçim dışını piksel piksel karşılaştır ve desteksiz oturumdaki yedeği ayrıca sına.

- Native destek gelecekte doğrulanırsa 32×32 miğfer düzenlemesi konum kayması olmadan yerleşir ve yüz, kalkan, tüm seçim dışı RGBA pikselleri özgün sprite ile birebir karşılaştırılır. Native destek yoksa seçici kapalı, tam görsel düzenleme ve yerel maskeli birleştirme ayrı görünür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` ve `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Native mask komutu gönderilmez. Yerel maskeli birleştirme native inpainting değildir; otomatik geometri/semantik doğruluk garanti edilmez. Native kalite ve partial ayrı yeteneklerdir.

## Further Notes

- [Product Requirements](../../../prd/mvp-03-art-production-and-editing.md)
- [MVP 2 paket kabulü (39.04)](../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında MVP 3 çalışması başlar.

### Local Tickets

- [01 — Masked Region Editing](tickets/01-masked-region-editing.md)
