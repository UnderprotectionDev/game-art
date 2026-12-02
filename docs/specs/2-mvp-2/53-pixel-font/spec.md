# 53 — Pixel Fonts

## Problem Statement

Türkçe metinde eksik glifler ve yanlış harf aralıkları oyun içindeki satırı bozabilir.

## Solution

Kullanıcı oyun metnini piksel fontuyla dener, eksik Türkçe glifleri tamamlar ve fontu BMFont olarak teslim eder; yerel font işlemesi örneklerde doğrulanır.

## User Stories

1. Oyun geliştiricisi olarak oyun metnini önizlemek istiyorum. Böylece fontun biçimini görebilirim.
2. Oyun geliştiricisi olarak eksik glifleri tamamlamak istiyorum. Böylece Türkçe cümleyi okuyabilirim.
3. Oyun geliştiricisi olarak BMFont teslim etmek istiyorum. Böylece motorda aynı satır uzunluğunu elde edebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

### Generate a Pixel Font

Piksel harflerden atlas hazırlanır ve kullanıcı kendi oyun metnini önizleyebilir; harf şekillerinin ve genişliğinin korunması yerel işleme deneyinde incelenir.

Oyun metnine uygun piksel font üretilir.

### Complete Missing Glyphs

Görev eşyaları örneğinde eksik Türkçe glifler listelenir; eksikler mevcut çizgi kalınlığına uygun biçimde tamamlanır ve cümle tekrar görüntülenir.

Eksik karakterler listelenir ve tamamlanınca cümle yeniden okunur.

### Deliver a BMFont

Bitmap font ile harf kodları, farklı harf genişlikleri ve boşluk bilgisi motorun okuyacağı biçimde taşınır; i ve m aynı genişliğe zorlanmaz.

Godot 4’te harf kodu, hücre, genişlik ve aralıklar doğru görünür; i ve m farklı genişliktedir, satır uzunluğu önizlemeyle aynıdır.

### Evaluate the Pixel Font Pipeline

Varsayılan yöntem AI metin-bitmap glif tasarımı ve yerel doğrulama/atlas/kerning. 53.04 yöntemi ürün örneklerinde doğrular ve kullanılabilir glif profili sınırlarını belirler; 53.01 bu kabul kaydına bağlıdır.

### Uygulama kuralları

Doğrudan görüntü modeline kusursuz alfabe çizdirmek yerine App-server metin turn’ünün belgelenmiş outputSchema alanından karakter kodu ve eşit genişlikte ikili bitmap glif satırları şemalı, gerektiğinde küçük gruplar halinde istenir. Bu ayrı metin üretim isteği üyelik kotasına tabidir; 53.04 gerçek izinli oturumda outputSchema, terminal metin ve JSON şema doğrulamasını sınar. Destek yoksa kullanıcıya sebep gösterilir; yerel bitmap düzenleyici/eksik glif tamamlama kullanılabilir, geçersiz çıktı onaylanmaz veya otomatik tekrar gönderilmez. Eksik, beklenmeyen veya yinelenen codepoint, yanlış satır boyutu ve boş glif reddedilir (space istisnası). Yerel çekirdek gerekli Unicode glif kümesini, satır genişliği, binary alpha, eksik/aynı/yakın glif, baseline, advance ve güvenli kerning değerlerini doğrular. Türkçe aksanlar ve eksik glifler kaynak stile uygun, düzenlenebilir ayrı bitmaplerle tamamlanır. BMFont atlas ve FNT kayıtları oluşturulur; 95 yazdırılabilir ASCII (space dahil) + 12 Türkçe glif profilinde 107 codepoint ve 7 örnek metnin motor genişliği ile yerel önizleme karşılaştırılır. Yakın-shape taraması olası karışıklığı işaretler; kerning yalnız raster glifler çakışmadan uygulanır, sabit kerning çifti sayısı zorunlu değil. Okunabilirlik kullanıcı onayı; native image font garantisi yok.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Görev eşyaları metnindeki eksik Türkçe glifler tamamlanır. BMFont motor import'unda harf kodu, hücre ve aralık doğru okunur; satır uzunluğu yerel önizlemeyle eşleşir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `fonts` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Manuel kanıt (karar): fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı; Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Yerel font algoritması doğrulanacak; kapsam BMFont teslimidir, TTF veya vektör font üretimi taahhüt edilmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/53-pixel-font/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Generate a Pixel Font](tickets/01-generate-a-pixel-font.md)
- [02 — Complete Missing Glyphs](tickets/02-complete-missing-glyphs.md)
- [03 — Deliver a BMFont](tickets/03-deliver-a-bmfont.md)
- [04 — Evaluate the Pixel Font Pipeline](tickets/04-evaluate-the-pixel-font-pipeline.md)
