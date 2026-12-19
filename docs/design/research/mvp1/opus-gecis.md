# GameArtCraft MVP1 · Geçişlerde durumun sahibi (Opus incelemesi)

Tarih: 19 Aralık 2026 · Girdi: `/tmp/gac-next/{draft,jump}` görüntüleri, `/tmp/gac-next-{draft,jump}.log`, `test-results/gac-next/*.spec.ts`, renderer + core kodu. Kod değiştirilmedi, app çalıştırılmadı.

## 1. Bağımsız model: hangi durum hangi nesnenin

| Durum | Sahibi olmalı | Geçişte beklenen |
|---|---|---|
| Source, Revision pikselleri, Export kaydı | Proje dosyası (değişmez) | Hiçbir gezinme etkilemez |
| Kaydedilmemiş düzenleme taslağı (silgi, ölçek, variant) | **Taban nesne** (Revision veya Candidate) + açık oturum. Görünüm değil | Her çıkışta ya korunur ya sorulur. Aynı tabanda tek taslak ya da açıkça birden çok |
| Generate prompt'u | Generate'in **Text/Reference** taslağı | AI edit'e taşınmaz |
| AI edit talimatı | **Hedef Revision** | Başka Revision'a ve Generate'e sızmaz |
| Zoom, Before/After, sekme | Görünüm | Sıfırlanabilir, tutarlı olsun |
| Arama sorgusu | Library gezintisi. Enter = "sonuçları göster" niyeti | Her yüzeyden aynı sonucu verir |
| Export akışı (hazırlık) | Görünüm | Sıfırlanabilir |
| Export makbuzu | Export kaydı (E-…), geçmiş bir yazma | "Şu anki dosya" durumu gibi gösterilmez |

Kayıp türleri: **görünen kayıp** (veri duruyor, ekran yok diyor), **gerçek kayıp** (bellekteki kullanıcı emeği gitti), **kalıcı kayıp** (diskteki kayıt bozuldu). Deneylerde kalıcı kayıp yok: `files: 2` sabit ve onaylı `result.generation.json` her koşuda aynı kaldı.

## 2. Bulgular (öncekilerde olmayanlar)

### B1 · Taslak koruması tek kapıda. Arama ve Close Project taslağı sessizce siliyor — gerçek kayıp, hata
- Kanıt: `draft-search/04-entered.png`: 1 vuruşlu taslakla üst aramada Enter'a basınca editör diyalog göstermeden kapanıyor. `05-reopened` "0 strokes". `jump/draft-close/03-closed → 04-reopened` Close Project'te de diyalog yok, yeniden açınca "No draft". Library kırıntısı ise "Leave without saving?" soruyor (`draft-back/03-leave`).
- Neden: soru yalnız `IdentityBar.handleBack` içinde (`editor-frame.tsx:268`). Arama `submitSearch` ile `detail: undefined` yapıp yüzeyi söküyor (`library-state.ts:46`, `project-creation.tsx:296`). `CloseProjectDialog` yalnız işleri soruyor. Taslak bellekte (`useReportDraft` → editör store), diske yazılmıyor.
- Sınıf: Source ve Revision sağlam, kullanıcının vuruşları gerçekten gidiyor. Sekme değişimi taslağı koruduğu için (`draft-tabs/03`) kullanıcı aynı korumanın her yerde olduğunu varsayar.
- Sınama: taslak açıkken 1) Mod+K → Enter, 2) Jobs hapı, 3) proje değiştir / yeni proje, 4) Import PNG, 5) pencere kapatma veya Cmd+Q, 6) worker çökmesi. Hepsinde ölçüt: diyalog veya taslağın korunması.

### B2 · Aynı Revision'da iki taslak varsa ikincisi sorulmadan gidebilir — kod kanıtı, hata ihtimali
- `useLeaveRequest` diyaloğu yalnız `drafts[0]` için açıyor (`draft-guard.ts:24`). Silgideki "Discard draft" doğrudan `onBack()` çağırıyor (`eraser-tool.tsx` `handleLeave`). Variant taslağı da açıksa ikinci kez sorulmuyor.
- Sınama: Eraser'da 1 vuruş, Variant'ta bir taslak, sonra Library → Discard. Variant'a dönülebiliyor mu bak.

### B3 · Taslak araç başına tutuluyor. Scale silgiyi görmüyor — görünen tutarsızlık, kasıt belirsiz
- `draft-scale/03` ve `04`: silgide 1 vuruş varken Scale "No draft · Apply starts one" diyor. Before görüntüsünde silinen piksel duruyor.
- Risk: kullanıcı ölçeklenen sonucun silmeyi içerdiğini sanır. Aynı tabandan iki paralel taslak oluşur. Hangisinin Candidate olacağı belirsiz.
- Sınama: silgi + Scale Apply (B4 düzelince). Sonuç Candidate'te silinen piksel var mı?

### B4 · Onaylı Revision'da Scale her zaman başarısız ve mesaj proje bozulması ima ediyor — hata
- Kanıt: hem taslaklı (`draft-scale/04-applied`) hem taslaksız (`jump/draft-direct/04`) "Scale failed · The corrected Candidate is unavailable. Check the project files." Önizleme yeşil "verified blocks", Apply etkin.
- Neden: core `scale_input_lineage` girdide `asset_id` varsa `RecordInvalid` döndürüyor (`crates/core/src/storage/project_files/records.rs:2351`). Bu `ArtifactUnavailable` mesajına dönüşüyor (`packages/contracts/src/editing/integer-scale.ts:43`). UI bu kısıtı bilmiyor.
- Kalıcı kayıp yok. Ancak mesaj kullanıcıyı proje klasörüne müdahaleye yönlendirebilir. Asıl kalıcı kayıp riski bu yönlendirmede.
- Karar gereken nokta: Revision'dan Scale izinli mi? İzinliyse core'u Eraser gibi yeni Candidate'e açmak gerekir. Değilse araç Revision'da kapalı olmalı ve "önce Candidate oluştur" demeli.

### B5 · Generate prompt'u Revision'ın AI edit talimatına sızıyor — yanlış hedefe ücretli iş riski, hata
- Kanıt: `jump-prompt/03-ai-entry.png`: Generate'e "A blue moonlit forest with no characters" yazıldı. Library → Knight R1 → AI edit… açılınca talimat aynı metin ve "Generate 1 edit" etkin. Log: `edit A blue moonlit forest… true`. AI edit'e "Repaint the shield red" yazıp Text only'e geçince bu metin text prompt'u oluyor (`text after Repaint the shield red`).
- Neden: tek form ve tek `prompt` alanı. Mod değişimi yalnız `mode` alanını değiştiriyor (`generate-form.tsx:274`).
- Sınıf: Generate taslağı üzerine yazılıyor (gerçek kayıp). Asıl risk, tüm sahneyi değiştiren bir metnin onaylı Revision'a edit olarak gönderilip kota harcaması.
- Sınama: fake Codex ile bu yolda Generate'e basılırsa gönderilen istek ("What's sent") hangi prompt'u taşıyor? Generate'e dönünce eski metin geri geliyor mu?

### B6 · Aynı nesneye üç farklı kimlik yazılıyor — sunum hatası
- `draft-search/05`: başlık "A-4284 / R1" iken tuval etiketi "After **C-B19A**" (taslaksız Eraser, `eraser-tool` `label` mantığı).
- `jump-prompt/03`: AI edit başlığı "Edit Asset **d1ab** · R **7946** · 7946c04c". Revision "**Source** · read-only" diye etiketleniyor. Oysa Library "A-8ACB/R1", Source da "SRC-…".
- `draft-search/04` inspector zinciri "SRC-FD63 › C-B19A › C-2208": tek import ve tek onay için iki C görünüyor.
- Risk: kullanıcı onaylı Revision yerine eski Candidate'i düzenlediğini sanar. "Source" sözcüğü sözlükteki değişmez Source ile çakışıyor.
- Sınama: 5 sn soru, "Şu an hangi şeyi düzenliyorsun?" Doğru cevap "Red potion R1".

### B7 · Inspect taslağı gizliyor ama koruyor — görünen kayıp, kasıtlı ama yanıltıcı
- `draft-approve/03`: 1 vuruşlu taslak varken Inspect "Viewing approved Revision R1 · Read-only". Durum satırı taslağı göstermiyor. `04-hidden-leave` ise görünmeyen taslak için "Leave without saving?" soruyor.
- Sınama: bu ekranda "Create variant" veya "AI Edit" basınca silgi taslağına ne oluyor (B1/B2 ile birleşebilir)?

### B8 · Export'tan başka sekmeye geçip dönünce yazma durumu sıfırlanıyor. Arama Enter'ı tutarsız — görünen kayıp
- `jump-output/02-global-search.png`: yazılıp doğrulanmış export'tan Art Direction'a geçip "missing-object" ile Enter'a basılınca Library sonuç yerine Export'u açıyor: "Prepared R1 · nothing written yet". Makbuz "next ID", dosya adı `knight.png`'ye dönmüş. Sonuçlar ancak kırıntıya basınca görünüyor (`03-crumb`). Editörde aynı Enter yüzeyi söküyordu (B1). Aynı niyet iki ayrı sonuç veriyor.
- Kalıcı kayıp yok. E-… kaydı duruyor, `jump-fresh` defteri gösteriyor. Risk: "yazılmadı" sanan kullanıcının aynı yola ikinci kez yazması.
- Sınama: sıfırlanmış ekrandan aynı yola tekrar Export. Üzerine yazma uyarısı çıkıyor mu, "Writes to this path" 2 kayıt gösteriyor mu?

### B9 · Değişmiş dosyada yeşil "Written and verified" baskın — kasıtlı ama yanlış okunur
- `jump-fresh/03-reopened.png`: dosya dışarıdan değişmiş (mavi kılıç). Yine de üstte Prepare ✓ Write ✓ Verify ✓, sağda yeşil "Written and verified" ve tabloda "3 pass" var. Değişiklik yalnız küçük "Current file decoded" notunda.
- Durum makbuza (geçmiş yazma) ait ama mevcut dosyanın adı ve önizlemesinin yanında duruyor. Önceki raporlardaki "büyük yeşil onay" önerisi bu durumda yanlış güven üretir.
- Sınama: "Diskteki dosya şu an doğru mu?" sorusu, doğru cevap için ≤5 sn.

### Küçük notlar
- Zoom (1:1) araç değişince Fit/64×'e dönüyor (`draft-zoom/04`). Görünüm durumu, kabul edilebilir. Ancak araç değişince sıfırlanacağı belirtilmiyor.
- `draft-close` başarısızlığı uygulama hatası değil, harness kaynaklı. Buton adı proje adını içeriyor ve `exact: true` eşleşmiyor. Jump koşusunda aynı yol geçti.
- Offline'da taslak "local draft still available" ile korunuyor. İyi.

## 3. Öncelik
1. **B1 + B2**: gerçek emek kaybı. Taslağı tabana bağla ve tek bir çıkış korumasını (arama, proje, pencere) her yerden çağır.
2. **B5**: yanlış hedefe ücretli istek. Prompt'u mod/hedef başına ayır.
3. **B4**: ya kapat ya düzelt. Mesaj proje bozulması ima etmesin.
4. **B6, B8, B9**: kimlik ve durumun sahibi görünür olsun.
5. **B3, B7**: taslak araç başına mı nesne başına mı, karar ver ve bir kez göster.

Kanıtlanmayanlar: uygulama kapanışı, çökme, Variant taslağı (B2) ve B5'in gönderilen istek içeriği. Bunlar yalnız koddan çıkarım, deney gerekiyor.
