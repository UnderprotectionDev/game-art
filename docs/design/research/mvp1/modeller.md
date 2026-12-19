# İki modelden çıkan tasarım kararları

[Karar raporu](README.md) · [Astra ilk tur](astra.md) · [Opus ilk tur](opus.md) · [Opus ikinci tur](opus-yanit.md)

İstenen iki model de çalıştı. GPT‑6.3 Astra Medium ana incelemeyi ve deneyleri yaptı. Claude Opus 5.5 Medium ilk turda ayrı bağlamda kendi kaynak taramasını yaptı. İkinci turda aynı model ve düzeyde yeni bir inceleme, iki yazılı metin ve Astra'nın dört somut itirazıyla başlatıldı. Bu sayfa Astra'nın karşı eleştirisini ve son kararını içeriyor. İlk turun bağımsızlığı analiz aşamasında sağlandı. Astra'nın ölçümleri ve ilk gözlemleri Opus bildirimi öncesinde oluştu, yazılı ilk metin bildirim geldikten hemen sonra kaydedildi. Tam kör iki rapor protokolü uygulanmadı. Opus'un ilk turda kısmi görüntü erişimi vardı. Kendi ilk metnindeki kare sayısı ve dökümü tutarsız olduğundan sayısal sonuçlarda ikinci tur ve ana test kayıtlarını kullandım. İlk metinlerde daha sonra geri çekilen ifadeler korunuyor.

## İtirazlar ve kanıtla değişen kararlar

### 1. Onay sahneyi değiştirmeli mi?

Astra'nın ilk tercihi onay boyunca merkezi sahneyi kayıtlı sonuca bağlamak ve iptalde geri dönmekti. Bu, yanlış resmin onaylandığı izlenimini azaltıyor. Opus, kişinin incelemek için seçtiği Before veya 64 px görüntüsünü tam karar anında kaybetmesine itiraz etti. İki açık yol önerdi. [Gerçek yolculuk](../../../../.claude/skills/verify-gameartcraft/journeys/approval.verify.ts#L100) özellikle Before'dan onayı ve kaydedilmiş adaydan farklı hedef seçimini kuruyor.

**Astra'nın son kararı** otomatik sahne geçişini geri çekmek. Opus'un “önce uygula sonra onayla” tek hamleye dönüşürse kullanıcı yeni sonucu incelemeden onaylamış olur. Sadece uyuşmazlık varsa varsayılan “Apply grid” kayıtlı yeni adayı üretir, sonraki onay ayrı kalır. İkincil “Review saved 32 × 32” kayıtlı adayı açık seçimle büyütür. Ardından onay hedefi kimliğiyle gösterilir. Before tek başına taslak sayılmaz. Taslak kaybı, Crop, zoom ve geri dönüş korunmalı. [DS kuralı](../../pages/design-system.md#L92) kesinleşmemiş sonucun onayını yasaklıyor. Daha önce kesinleşen farklı bir adayı açıkça seçerek onaylamayı yasakladığı çıkarılamaz.

### 2. Üç hazır, bir başarısız

Astra ilk turda hazır üç adayı incelemeyi her durumda öne aldı. Opus, [defaultSlot](../../../../apps/desktop/src/renderer/features/jobs/ui/workspace/jobs-workspace.tsx#L49) ve [S4 seçimi](../../../../.claude/skills/verify-gameartcraft/journeys/generation.verify.ts#L153) ile örneğin varsayılan olmadığını gösterdi. Kontrol ettim. Bir aday varsa fonksiyon adayların sonuncusunu tercih ediyor. Kullanıcı hatalı slotu bilerek açmış.

**Değişiklik** iş özetinde mevcut sonuçlar, açıkça seçilen hatalı slotta o slotun telafisi öncelikli. “3 ready · 1 failed” ve “Review S1–S3” Retry'a yakın kalmalı. Kullanıcının S4'ü inceleme amacı yalnız nedeni öğrenmek de olabilir. Yeni AI isteğini otomatik tetikleme. Sonucu belirsiz işte tekrarın olası bedeli görünür kalsın.

### 3. ID, isim ve ölçek

Opus ilk turda onay fiilinden ID'yi kaldırıp küçük görseli Fit ile açmayı önerdi. Astra aynı adlı farklı adayları ve korunması gereken 1:1 niyetini sordu. Opus [Editor store](../../../../apps/desktop/src/renderer/features/editor/store/editor-store.ts#L72) üzerinden Fit'in zaten ilk değer olduğunu doğruladı. Küçük 1:1 örneği kullanıcı yolculuğunda özellikle seçilmişti. ID silme ve yeni varsayılan Fit önerilerini geri çekti.

**Kalan fark** Opus ID'yi düğmede tutmaya daha yakın. Ben isim, slot ve sonucu başlıkta, kısa kimliği eylemle birlikte görünür tutmayı öneriyorum. Dar alanda ikisi ayrılıyorsa ID düğmeye geri dönsün. Aynı ad ve aynı küçük resmi taşıyan iki sonuçla sınanmalı. Kimlik saklamak görsel sakinlik adına yanlış seçim maliyeti yaratır.

### 4. Mor, sıcak zemin ve renk sayımı

Opus'un ilk yorumunda danger'ın CSS başvuru sayısı ve kullanılmayan mor ön plandaydı. Astra kullanım sayısı ile görünür alanı, ayrıca lavanta ve yeni başarı moru arasındaki çakışmayı sorguladı. Opus ikinci turda 127 görüntüde yaklaşık renk eşleştirmesi yaptı. %0,05 alan eşiğini turuncu 110 karede, danger bir karede geçti. Alarm renginin baskın olduğu yorumunu ve moru geri çekti. Yakın RGB değerleri benzer sanatı da sayabilir. Bu bir dikkat veya oturum sıklığı ölçümü değil. Benim [nötr alan incelemem](kanit.md) farklı bir soruya cevap veriyor. İki ölçüm birlikte geniş nötr alan ile az ama dikkat çeken eylem renginin bir arada olduğunu gösteriyor.

Opus'un sıcak çevre deneyi boş proje ve proje değiştiricide sınanabilir. Tuvale yaymayı önermiyorum. Onaylanan sanatın hareketle rafa taşınması önerisindeki 150–200 ms de mevcut 120 ms kararını aşar. İlk deneme hareketsiz, aynı küçük resim ve R numarasıyla yapılmalı. Kullanıcı Library'ye dönünce yerini bulamıyorsa sonlu bir vurgu denenebilir. Kullanıcıyı onay sonrası zorla başka sekmeye geçirme.

### 5. Hiyerarşi ve yoğunluk

Opus küçük boyut oranının tek başına problem olmadığını ve iki turuncu eylemi vurguladı. Katılıyorum. Ölçümde hangi metinlerin küçük kaldığını ayrıca ayırdım. [Remap](../../../../apps/desktop/src/renderer/features/editor/ui/workspace/palette-tool.tsx#L862) iki farklı adla aynı handleSaveRemap işlevini çağırıyor. [HD](kanit/hd.png) iki gerçekten farklı işlem gösteriyor. Birinde tekrar kaldırılmalı, diğerinde durum önceliği belirlenmeli. Bütün çift turuncu örnekleri eşit P0 görmek için dayanak yok.

Opus'un dar dock için ilk görsel tahminini geometriyle değiştirdim. 760'ta Pixel Inspect'te 276 px tuvalin 104 px'lik düşey aralığı çakışıyor. Dock genişliği 356, tuval genişliği 372 px. Bu sayı her resmin belli bir yüzdesinin gizlendiği anlamına gelmiyor. Kırpılan bölümün içeriği zoom ve pan ile değişir.

### 6. Başarı ve güven

Opus export'ta olumlu sonuç eksikliği yorumunu geri aldı. [Gerçek sonuçta](kanit/ihrac.png) aşamalar, yeşil doğrulama ve teslim kimliği var. İki model de olağan başarıda eşleşen teknik ayrıntıları ikinci sıraya, hata ve belirsizlikte ilgili kanıtı ilk sıraya alıyor. Astra'nın ilk tur sonrasında yakaladığı [teyitsiz onay](kanit/17-unconfirmed.png) bu kuralın daha önemli örneği. Kullanıcıya gereksiz güvence vermek ile doğru belirsizliği saklamak aynı derecede tehlikeli olabilir.

**Sonuç** İki modelin oy sayısı tasarım kanıtı sayılmadı. Uyuşmazlıkları davranış kodu, gerçek görüntü ve yanlış seçimin maliyeti belirledi. Tercih, uzun dönem yorgunluk ve görev hızını ancak kullanıcı çalışması ayırabilir.
