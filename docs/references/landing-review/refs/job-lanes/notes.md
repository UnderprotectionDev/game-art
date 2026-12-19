# job-lanes: cümleden paralel iş şeritlerine (davranış referansı)

Kapalı kaynaklı / ticari şablon bileşenleri, yalnızca davranış referansı. Kod kopyalanmadı. Ölçümler Playwright (Chromium headless, 1440x900, dsf 1). Doğrudan gözlenmeyen her şey "çıkarım".

Önceki notlar: [paid-recreate.md 1 (Fleet)](../../paid-recreate.md#1-fleet-şablonu-cümle-paralel-şeritlere-dağılıyor) ve [2 (Agent Flow)](../../paid-recreate.md#2-kokonut-agent-flow-hero-düğüm-grafiği-nabzı).

Dosyalar: `fleet-{01-start,02-mid,03-end}.webp`, `fleet-sequence.webp` (12 kare, ms etiketli), `fleet-clip.webm` (6 s, **2x hızlı** oynatma, gerçek süre ~12 s), `kokonut-agentflow-{01-start,02-mid,03-end}.webp`, `kokonut-agentflow-sequence.webp`, `kokonut-agentflow-clip.webm` (6 s, gerçek zamanlı).

Ölçüm yöntemi: sayfada her `requestAnimationFrame`'de kart metninin satır farkı (yeni görünen satır + zaman damgası) kaydedildi. Bu ayrı bir çalıştırmada, **ekran görüntüsü almadan** yapıldı (yakalama süreleri kaydırmasın diye). Kare dizisi ayrı çalıştırmada alındı. t=0 yükleme/hydration sonrası, sayfa kaydırıldıktan sonraki an.

## A. Fleet şablonu (`job-lanes` ana kaynağı)

- Kaynak: <https://fleet-template-omega.vercel.app/>
- Tetik: **sayfa yüklenince otomatik** (kaydırmaya bağlı değil). Kartın altında `Replay` düğmesi var, tıklayınca aynı dizi baştan başlıyor (ölçüldü: yeniden oynatmada zamanlar aynı, ±100 ms).
- Teknik: canvas yok (0 `<canvas>`), 46-50 SVG. `getAnimations()`: `ring` (520 ms, linear, dönen halka), `chip` (200/220 ms, linear), `roll` (320 ms, linear, rakam kaydırma), `flex-basis` (**500 ms, cubic-bezier(0.23, 1, 0.32, 1)**, ease-out-quint benzeri, bir bölümün genişlemesi) ve `opacity` geçişi (200 ms, cubic-bezier(0.4,0,0.2,1)). Yani zaman çizelgesi JS state makinesi, küçük geçişler CSS (çıkarım).
- SSR ilk karesinde cümle tam yazılı görünüyor, hydration sonrası silinip yeniden yazılıyor (ilk kare tam cümle, ~40 ms sonra boş). Bu tuzağa dikkat (flash).

### Zaman çizelgesi (ms, probe saati)

| Zaman | Olay |
|---|---|
| 0 - 3440 | Cümle **karakter karakter yazılıyor**, ~23 ms/karakter (toplam ~148 karakter, ~3.4-3.5 s). Alt çizgiler: `under €600` pembe, `Fly after 6pm Friday` mor/mavi, `a hotel near Ribeira with a bath` yeşil, `dinner Saturday where locals go` turuncu (2 px, soldan açılma). |
| ~3500 - 4300 | Duraklama (~0.8-0.9 s). Dört şerit "Waiting for the task". |
| 4430 / 4580 / 4730 | Şeritler **150 ms arayla** başlıyor: `Opening fareboard.com` (Flights), `Opening staybook.com` (Stays), `Opening mesa.pt` (Dinner). Checker biraz sonra `Reading the fare rules` (5.5-5.6 s). |
| 5126 | Sayaç `0:01` (sayaç şeritlerin başlamasıyla ~4.1 s'de başlıyor, sonra 1 s artış, `0:12`'ye kadar). |
| 5.1 - 8.2 s | Durum satırları ~0.4-0.9 s aralıkla değişiyor (`Searching London to Porto` 5.13, `Hotels near Ribeira...` 5.38, `Tasca do Largo · Sat 25` 5.53, `14 flights. Sorting by time` 6.53, `Only rooms with a bathtub` 6.28, `Reading reviews in Portuguese` 6.43, `€134 · bath` 7.18 ...). |
| 8.98 - 12.3 | Stays'te `A bath, or €38 less? Ribeira in 5s` geri sayım 1 s'de bir azalıyor (`5s` 8.98, `4s` 9.48, `3s` 10.48, `2s` 11.48, `1s` 12.32). |
| **9.63** | **Dinner biter**: `Tasca do Largo / Sat 20:30, table for 2` (turuncu 20:30 hapı seçili, diğer saatler üstü çizili, turuncu onay). İlk biten. |
| **10.43** | **Flights biter**: `TP 1331, Fri 19:05 / Bags in, back Sun 20:40`, yay üstünde `€236 for two`. Toplam sayacı `€0 → €236` (rakamlar kayarak, `roll` 320 ms), ilerleme çubuğunun mor dilimi doluyor. |
| **14.62** | **Stays biter**: `Casa Ribeira / 2 nights, free to cancel`, `€268` ekleniyor (toplam `€504`), çubuğun yeşil dilimi uzuyor. |
| **16.12** | **Checker biter**: fiş `Total €512`, `Within budget / City tax is paid at check-in`, toplam `€512`, çubuk pembe dilimle doluyor, `Approve and book €512` düğmesi pasiften aktife (siyah) geçiyor. |

- **Toplam:** yazma 0-3.5 s, şerit çalışması ~4.3 s → 16.1 s (**~11.8 s**), uçtan uca ~16.1 s. Sayaç `0:12`. Önceki notta yazan "hepsi ~6 s'de bitiyor" **yanlıştı** (alttaki "six seconds" metni kopya metin, gerçek süre değil).
- Şerit başına bitiş farklı: **9.6 / 10.4 / 14.6 / 16.1 s** (Dinner, Flights, Stays, Checker). Paralellik hissi buradan geliyor: dört şerit aynı anda başlıyor, her biri kendi hızında bitiyor.
- Şerit sahneleri: uçuşta yay çizgisi + uçak ucu, konaklamada iki otel kartı (biri soluyor/seçiliyor, yeşil onay), yemekte saat hapları, kontrolde fiş kâğıdı satır satır doluyor. Her şeridin başlığında dönen halka biterken **dolu onay işaretine** dönüyor (şerit rengiyle).
- Easing hissi: yazı doğrusal (sabit tempo), çubuk/rakam kısa (200-500 ms) ease-out geçişler.

## B. Kokonut Agent Flow Hero (ikinci kaynak)

- Kaynak: <https://kokonutui.pro/docs/components/heroes#agent-flow-hero> (panel sayfa yüklenince oynuyor).
- Teknik: SVG (31-34 `<path>`, canvas yok), düğümler DOM kartları. `getAnimations()`: yalnızca `pulse` (2000 ms, linear). Düğümler arası **nabız noktası** CSS animasyonu değil, JS ile yol boyunca ilerliyor (çıkarım, çünkü `getAnimations` dışında hareket görülüyor).
- Düğümler: `Trigger` → `Plan the response` → üç paralel araç (`Search docs`, `Query CRM`, `List charges`) → `Output (Draft reply)`. Altta ayrıntı paneli (`Query CRM`) ve `Trace` (Gantt çubukları, dikey oynatma kafası).
- Zaman çizelgesi (Replay tıklandıktan sonra, probe saati, ms): 
  - 0.49 s `Trigger` biter (`T-20931 · webhook`).
  - 0.99 s `Plan the response` `Running...` (Trigger → Plan kenarında nabız).
  - **2.39 s** Plan biter (`3 tool calls · 1.2s`), kenarlarda nabızlar fan-out.
  - **2.89 s** üç araç **aynı anda** `Running...` (fan-out gecikmesi ~0.5 s).
  - **3.37 s** `Query CRM` biter (`12 rows · 84ms`), **3.72 s** `Search docs` (`4 passages · 312ms`), **4.02 s** `List charges` (`2 charges · 640ms`). Etiketteki süreler (84/312/640 ms) **görsel etiket**, gerçek bitiş farkları 350-650 ms.
  - **4.52 s** `Draft reply` `Running...`, **5.34 s** `Completed` (`Refund queued · 0.8s`, `Tokens 2,184`, `Cost $0.0041`). Üstte `Running 0.xx s` saati 5.30 s'de `Completed 5.30s`.
- Toplam akış ~**5.3 s**, sonra ~**4.2 s** durup **kendiliğinden yeniden başlıyor** (yükleme çalıştırmasında `Completed` 5.03 s, yeni `Run #4822` 9.23 s'de, sonra `#4823` ...). Yani **döngü ~9.2-9.5 s** (önceki notlarda "Replay ile" yazıyordu, otomatik döngü eksikti).
- Düğümün durumu: çalışırken sağ üstte dönen halka, altta ince ilerleme çizgisi, bitince yeşil onay. Kenar rengi nötr gri → aktif tona 300 ms geçişle dönüyor (önceki notta ölçülmüştü, bu turda `getAnimations`'ta görülmedi, çünkü geçiş kısa ve örneklemeye denk gelmedi, çıkarım).
- Trace çubukları düğüm çalışırken büyüyor, bitince tam uzunlukta kalıyor. Oynatma kafası (dikey çizgi) soldan sağa ilerliyor, doğrusal (zaman çizelgesiyle birebir).

## Karşılaştırma ve uyarlama notu

- Fleet: **cümle → paralel şerit**, süreler uzun (16 s), kesinlikle kısaltılmalı. Agent Flow: **fan-out + paralel bitiş** düğüm grafiği, süre 5.3 s, kendiliğinden döngü. Bizim için en uygun zaman ölçeği Agent Flow'unki (~5 s), anlatım ise Fleet'in (yazılan istem + dört bağımsız şerit).
- Şerit bitişlerinin eşit olmaması önemli: aynı anda başla, farklı zamanda bit (örnek aralık: ilk biten ~%55, son biten %100 toplamın).

## Kapatılan eski boşluklar

- Fleet: yazma süresi (~3.4 s, 23 ms/karakter), şerit başlama gecikmesi (150 ms), toplam gerçek süre (16.1 s, "6 s" değil), şerit bitiş sırası ve zamanı, geçiş eğrileri (`getAnimations`).
- Agent Flow: otomatik döngü (~9.2 s), düğüm başına başlangıç/bitiş zamanı, fan-out gecikmesi (0.5 s), toplam 5.3 s doğrulandı.
- Açık: kenar rengi 300 ms geçişi bu turda ölçülmedi, nabız noktasının hareket eğrisi ölçülmedi.
