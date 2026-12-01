# Asset İhtiyaç Listesi

Design Document veya kullanıcının ihtiyaçlarından ayrı Asset Task List oluşur; yapılacak, üretildi ve onaylandı durumları Generation Job ve Asset kimliğinden ayrıdır.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### İhtiyaç listesi oluşturma

Dokümandan goblin yürüyüş ve saldırı gereksinimleri gibi ayrı Asset Task kayıtları çıkarılır; kullanıcı ihtiyacın durumunu iş kuyruğundan bağımsız izler.

Tasarım dokümanından veya kullanıcı girdisinden kalıcı durum takipli Asset Task oluşur.

### İhtiyaçtan üretim başlatma

Henüz karşılanmayan ihtiyaç için üretim işi başlatılır; Generation Job kimliği Asset Task kimliğinin yerini almaz.

Açık ihtiyaç için yeni Generation Job başlatılabilir.

### Mevcut onaylı görselle karşılama

Kullanıcı mevcut uygun görselin onaylı Revision'ını ihtiyaca bağlayarak yeni üretim gereksinimini ortadan kaldırabilir.

Uygun onaylı Revision ihtiyaca bağlanır ve yeniden üretim gerekmez.

## Tamamlanma Ölçütleri

- Dokümandan goblin yürüyüş ve saldırı ihtiyaçları çıkarılır; üretim ve onay durumları ayrı takip edilir, mevcut uygun revizyon bağlanabilir. Kullanıcı açık saldırı ihtiyacından üretim işi başlatır.

## Kapsam Sınırları

- Asset Task bir Generation Job veya mevcut Asset değildir. Klasör adaylarını önerme ve eşleştirme ayrı akışta onay gerektirir.
