# 21 — Offline Local Work

## Problem Statement

İnternetin kesilmesi yerel çizim ve teslim çalışmalarımı durdurmamalı.

## Solution

İnternet veya Codex oturumu yokken proje açma, galeri, tekil PNG içe aktarma, yerel araçlar, onay ve PNG dışa aktarımı AI işi açmadan çalışır.

## User Stories

1. Oyun geliştiricisi olarak yerel araçlarla çevrimdışı teslim almak istiyorum. Böylece kayıtlı projede çalışmayı sürdürebilirim.
2. Oyun geliştiricisi olarak bağlantı isteyen işlemleri görmek istiyorum. Böylece hangi işleri ertelemem gerektiğini anlayabilirim.
3. Oyun geliştiricisi olarak paketlenmiş MVP’yi oyundaki çıktıya kadar sınamak istiyorum. Böylece MVP 2 kararını kabul kanıtına dayandırabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

MVP’nin bütünleşik başarısı ilk oyunda kullanılan şeffaf PNG’ye kadar geçen süre, harici araçsız kabul oranı, onaylı yeni AI asset’i başına gerçek AI istek sayısı, onaylı asset başına etkin yerel düzeltme süresi, ilk Generation Job’da kabul oranı ve yalnız yerel düzeltmeyle çözüm oranıyla değerlendirilir. Aynı işte başarısız aday sırasının yeni Generation Attempt’i yeni ilk iş sayılmaz fakat istek sayısına dahildir; saf yerel içe aktarım AI asset’i sayısına dahil edilmez. Sağlayıcı bekleme süresi etkin yerel düzeltme süresine girmez. Ölçüm yerel iş kayıtları ve kullanıcı gözlemiyle yapılır; boş ölçüm kümesinde oran raporlanmaz, hedef değerler ilk deneylerden sonra belirlenecektir.

### Complete the Local Workflow Offline

İnternet veya oturum yokken kullanıcı mevcut projeden içe alınan görseli yerel grid, chroma, renk, silgi ve ölçekle düzeltir, onaylar, PNG alır.

İçe aktarılan PNG yerel araçlarla düzeltilip onaylanır ve dışa aktarılır; yeniden açılışta erişilebilir kalır.

### Identify AI Operations That Require a Connection

AI üretimi veya prompt düzenleme gibi bağlantı gerektiren işlemler açıkça kullanılamaz görünür; galeri ve yerel düzenleme bundan etkilenmez.

AI gerektiren işlemler bağlantı yokken kullanılamaz olarak bildirilir.

### Verify the Packaged MVP in a Game

MVP 2’ye geçmeden önce paketlenmiş uygulamada [MVP Acceptance Scenario](../../../prd/1-mvp.md#senaryo) baştan sona yürütülür. Bağlantı açıkken şövalye prompt ile düzenlenir, yerel araçlarla tamamlanıp onaylanır ve oyunda 64×64 şeffaf PNG olarak açılır. Stil kapalı HD örneği kendi hedef ölçüsünde teslim edilir. Ardından bağlantı kesilir ve çevrimdışı yerel akış aynı projede sınanır.

MVP’nin bütünleşik başarısı ilk oyunda kullanılan şeffaf PNG’ye kadar geçen süre, harici araçsız kabul oranı, onaylı yeni AI asset’i başına gerçek AI istek sayısı, onaylı asset başına etkin yerel düzeltme süresi, ilk Generation Job’da kabul oranı ve yalnız yerel düzeltmeyle çözüm oranıyla değerlendirilir. Aynı işte başarısız aday sırasının yeni Generation Attempt’i yeni ilk iş sayılmaz fakat istek sayısına dahildir; saf yerel içe aktarım AI asset’i sayısına dahil edilmez. Sağlayıcı bekleme süresi etkin yerel düzeltme süresine girmez. Ölçüm yerel iş kayıtları ve kullanıcı gözlemiyle yapılır; boş ölçüm kümesinde oran raporlanmaz, hedef değerler ilk deneylerden sonra belirlenecektir.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- Bağlantı kesikken proje açılır, galeri kullanılır, harici PNG içe alınır; grid, chroma-key, eşik, renk, silgi/geri alma, tam sayı ölçek, onay ve dışa aktarım tamamlanır. Yeniden açıldığında kaynak ve sonuç erişilir, AI iş günlüğünde yeni gönderim yoktur.
- MVP 2’ye geçmeden önce paketlenmiş uygulamada [MVP Acceptance Scenario](../../../prd/1-mvp.md#senaryo) baştan sona yürütülür. Bağlantı açıkken şövalye prompt ile düzenlenir, yerel araçlarla tamamlanıp onaylanır ve oyunda 64×64 şeffaf PNG olarak açılır. Stil kapalı HD örneği kendi hedef ölçüsünde teslim edilir. Ardından bağlantı kesilir ve çevrimdışı yerel akış aynı projede sınanır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `jobs`, `editing`, `library` ve `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- E2E (Playwright): paketlenmiş uygulamada sahte sağlayıcıyla PRD 1 senaryosunun on adımı.
- Manuel kanıt: gerçek Codex oturumu, Godot 4’te açılan PNG ve imzalı/notarize DMG. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- CI: Native bağımlılık, Electron, paketleme veya süreç köprüsü değiştiğinde `ci.yml / package-smoke` çalışır. Yayın öncesinde zorunludur.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- AI gerektiren işlemler çevrimdışı çalışıyormuş gibi gösterilmez. Tamamlanmış yerel çalışma bulut eşitlemesi anlamına gelmez.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/21-offline-local-work/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Complete the Local Workflow Offline](tickets/01-complete-the-local-workflow-offline.md)
- [02 — Identify AI Operations That Require a Connection](tickets/02-identify-ai-operations-that-require-a-connection.md)
- [03 — Verify the Packaged MVP in a Game](tickets/03-verify-the-packaged-mvp-in-a-game.md)
