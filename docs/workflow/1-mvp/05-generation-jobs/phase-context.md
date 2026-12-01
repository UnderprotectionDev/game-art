# Arka Plan Üretim İşleri ve Yeniden Deneme

Generation Job arka planda yürür; Candidate Slot ve Generation Attempt ayrı izlenir. Kısmi hata, iptal, kapanış ve kullanım limitinde tamamlanan sonuçlar korunur.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

İş başlatma, iptal, durum geçişleri ve yeniden açılışta kurtarma Rust’ta tek yerde yürütülür. Kullanıcının hata durumu iş kaydıyla ilişkilendirilir; loglara oturum anahtarları veya varsayılan olarak ham prompt ve görsel içeriği yazılmaz. Geçici çıktı doğrulandıktan sonra son konumuna taşınır, günlük dosya sonucuyla uzlaştırılır.

## Alt Fazlar

### Kuyruk ve İlerleme Durumu

Generation Job başlatılırken istenen aday sayısına göre Candidate Slot oluşturulur, her slotun ilerlemesi diğerlerinden bağımsızdır.

Kalıcı iş kimliği, ilerleme ve aday sıraları görünür; aynı istek kimliği yalnız bir iş oluşturur.

### Başarısız Aday Sırasını Yeniden Deneme

Dört adaydan biri başarısız olursa yalnız o slota yeni Generation Attempt bağlanır; üç başarılı aday tekrar istenmez. Sağlayıcıya gönderilmiş ancak sonucu belirsiz istek otomatik tekrarlanmaz.

Yalnız başarısız sıra için aynı işte yeni deneme açılır; sonucu belirsiz istek otomatik tekrarlanmaz.

### İptal, Kapanış ve Log

İptal isteği çalışan işe iletilir; kalıcı iş günlüğü, doğrulanmış dosyalar ve tamamlanmış adaylar yeniden açılışta uzlaştırılır.

Kalıcı günlük yeniden açılışta diskteki sonuçlarla uzlaştırılır; iptal veya kapanış başarılı adayları kaybettirmez.

### Kullanım Limitinde Durma

ChatGPT plan limiti dolduğunda gönderim durur; alınmış PNG'ler kullanılabilir ve varsa limit sıfırlanma zamanı gösterilir.

Plan limiti dolunca biten adaylar korunur, otomatik deneme durur ve varsa sıfırlanma zamanı gösterilir.

## Tamamlanma Ölçütleri

- Dört sıralı tek işte üç başarılı aday ve bir hata oluşturulur; sadece eksik sıraya yeni deneme açılır. İptal, çökme ve limit senaryolarından sonra başarılı dosyalar korunur, belirsiz gönderim tekrarlanmaz.
- İlk süreçte bir aday sırası için istek sürerken ikinci süreç aynı projede yazmayı dener. İş günlüğü ve sağlayıcının aldığı istekler karşılaştırılır. İkinci süreç yeni bir deneme veya ikinci bir AI isteği oluşturamaz.
- Kısmi başarı, iptal, limit ve kapanış durumları sahte sağlayıcıyla tekrarlanır. Gerçek Codex yolundan gelen adayların aynı iş günlüğüne kaydı AI ile aday üretiminde doğrulanır.
- Araç durumu önceden sorgulanamıyorsa doğrulanmış Codex yolunda sabit bir metinle ilk iş çalıştırılır. İşin sonucu bağlantı ekranındaki araç durumuna yansır.

## Kapsam Sınırları

- İş günlüğü cihazdaki ayrı SQLite dosyasında kalıcıdır; ürün kararı Rust çekirdeğindedir. Reçete çalıştırma veya farklı üretim istekleri arasında genel tekrar önleme bu faz değildir.
