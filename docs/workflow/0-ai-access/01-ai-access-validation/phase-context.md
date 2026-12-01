# Codex Görsel Erişimini Doğrulama

Mac’te geliştiricinin kendi ChatGPT oturumuyla, API anahtarı olmadan GPT Image üretiminin programatik yolla çalıştığı ve kullanımın OpenAI koşullarına uygun olduğu doğrulanır. Tüm geçiş koşulları sağlanmadan MVP başlamaz; olumsuz veya belirsiz sonuçta B planı değerlendirilir, henüz seçilmez.

Bu faz PRD 0 doğrulama kapsamındadır.

## Alt Fazlar

### Programatik Yol ve Metinden PNG

Geliştiricinin mevcut Mac Codex oturumu kullanılır; uygun programatik arayüz deneyle belirlenir ve dosya gerçek PNG olarak yeniden okunur.

exec, SDK veya app-server arasından seçilen yolla Git deposu olmayan sıradan bir klasöre okunabilir PNG üretilir.

### Referanstan Üretim ve Prompt ile Düzenleme

Metin üretiminden bağımsız olarak bir görsel girdiyle yeni bir sonuç alınır, ardından doğal dille mevcut görsel değiştirilir; aynı erişim yolu kullanılmalıdır.

Aynı yolla referans görselden üretim ve prompt ile düzenleme çalışır.

### Codex Hata Durumlarında Yönlendirme

Eksik kurulum, kapalı oturum ve görsel aracının bulunmaması ayrı ayrı görülür; sorunlu durumda üretim başarısı varsayılmaz.

Codex kurulu değilken, oturum kapalıyken veya görsel aracı yokken kullanıcı uygulanabilir yönlendirme görür.

### Erişilebilir Kontrollerin Kaydı

Deneyde erişilebilen her kontrol gerçekten kullanılabilirliğiyle kaydedilir; bu kayıt sonraki ürün yetenek listesinin dayanağıdır.

Seçilen yol ile kalite, maske, çözünürlük, saydamlık, ara görsel ve aday sayısı desteği ayrı ayrı yazılı kaydedilir; dört adayın ayrı isteklerle üretilebilmesi yeterlidir.

### Kullanım Koşulları Uygunluk Kararı

Teknik olarak PNG alınması tek başına geçiş izni değildir; üçüncü taraf uygulamada oturumun programatik kullanımına ilişkin olumlu uygunluk değerlendirmesi gerekir.

Kullanımın OpenAI koşullarına uygunluğu olumlu sonuçlanır; olumsuz veya belirsiz sonuç MVP geçişini durdurur.

## Tamamlanma Ölçütleri

- Geliştiricinin Mac'inde seçilen tek programatik yol ile Git dışı klasöre okunabilir PNG, referans üretimi ve prompt düzenlemesi gösterilir; kapalı oturum yönlendirmesi, yazılı kontrol kaydı ve olumlu kullanım koşulları değerlendirmesi birlikte doğrulanır.

## Kapsam Sınırları

- Bu, kullanıcıya sunulan uygulama bağlantısı değil bir geçiş deneyidir. B planı ve API anahtarlı alternatif seçilmiş sayılmaz; mevcut ücretsiz uygulama ve ChatGPT planı kararları korunur, programatik yol deneyle belirlenir; tek istekte çoklu aday şart değildir.
