# 00 · Shared Shell

Ortak: [DS](../design-system.md) · [Durumlar](10-shared-dialogs-and-states.md). Önerilen kompozisyon, Paper'da seçilecek; domain modülleri navigasyon maddesi değildir.

**Yüzey sınırı:** 00.1 ve 00.2 aynı masaüstü pencere kabuğunun normal ve editör kompozisyonlarıdır. 00.3, bağımsız AI/yerel durumların bu kabuktaki gösterimidir; ayrı navigasyon ekranı değildir. Editor araçları 06, AI tanı içeriği 02, ortak hata içeriği 10 tarafından tanımlanır.

| Ekran | Ne çizilir |
| --- | --- |
| 00.1 · Project shell | Yerel proje kimliği, çalışma alanı, navigasyon |
| 00.2 · Editor shell | Görsel odaklı geniş viewport, araçlar ve inspector |
| 00.3 · Independent availability | AI, yerel sahiplik ve worker durumları |
| 00.4 · Subject workspace (MVP 2 genişleme) | Character Card gibi konu kayıtlarının aynı kabukta açılma sözleşmesi |

**09 teslim durumu (9 Aralık 2026):** Mevcut MVP çalışma yüzeyleri Library, Art Direction (Palette ve Style Profile), Generate & Jobs (composer ve iş listesi) ve AI Connection olarak ayrılmıştır. Bu gezinme kullanıcı geri bildirimiyle yığılmış form düzenini düzeltir; aşağıdaki Paper kabuk önerisinin nihai onayı değildir.

## Kabuk katman modeli

Öneri (Paper'da çizildi, kullanıcı onayı bekliyor). Kabuk üç derinlik katmanından oluşur; her katman aynı dört bölgeyi (üst bar, sol sidebar, içerik, sağ inspector) farklı içerikle doldurur. Yeni bir domain kavramı yeni navigasyon sekmesi açmaz, bu katmanlardan birine yerleşir.

| Katman | Nasıl açılır | Üst bar | Sol sidebar | İçerik | Inspector |
| --- | --- | --- | --- | --- | --- |
| 1 · Project | Sekme: Library, Generate, Tilesets, Jobs, Art Direction | Proje kimliği, 5 sekme, arama, Import PNG | Aktif sekmenin kendi gezinmesi (Library: tag + quick filter; Jobs: filtre; Art Direction: profil/palet) | Koleksiyon veya form | Seçili öğe özeti ve birincil eylem |
| 2 · Subject (MVP 2) | Library'de bir Character Card'a çift tık / Open | Değişmez; Library sekmesi aktif kalır | Library sidebar'ının yerini konu ana hattı alır: `‹ All Assets` geri, konu kimliği, bölümler (Overview, Views, Animations, Portraits, Equipment) ve sayıları | Seçili bölüm; başlıkta bölüme özgü eylemler | Seçili yön/klip/asset; onay durumu ve eylemler |
| 3 · Item | Bir Candidate, Revision, yön görünümü veya klipten Edit | Değişmez; geri bağlamı (`‹ Knight · Views`) | Araçlar (06) | Canvas; klip için alt timeline bandı (MVP 2, 23) | Aktif araç kontrolleri |

Kurallar:

- Üst bar, durum çubuğu ve 5 sekme hiçbir katmanda değişmez; kullanıcı her zaman projeyi, Jobs ve AI durumunu görür. Kabuk breadcrumb'ı katmanı söyler: `Library › Characters › Knight › Views`.
- Konu katmanı bir "sayfa" değil Library'nin derinleşmesidir; `Esc` / `‹ All Assets` bir üst katmana döner, seçim ve kaydırma korunur.
- Üretim her zaman tek Generate composer'dan geçer. Konu katmanındaki "New animation", "Generate missing views" gibi eylemler Generate'i o konu ve bölüm bağlamıyla (referans, hedef ölçü, yön) önceden doldurulmuş açar; sonuçlar yine Jobs › Review'a düşer. Konu sayfasında ikinci bir üretim formu yoktur.
- Onay birimi tekil görsel/klip kalır: yön bazında onay (32, 33) Review'da yön kartlarıyla yapılır; konu sayfası yalnız durumu gösterir ve yalnız reddedilen yönün yenilenmesini başlatır.
- Character Card tek bir birleşik Asset değildir (31). Konu sayfasındaki her hücre kendi Asset/Revision kimliğini gösterir; Export bölüm veya öğe bazındadır (ör. sekiz yön → tek `SpriteFrames`, 33).

**MVP 1'de:** Character Card, yön görünümleri ve klipler yoktur. Şövalye A-01 tekil bir Asset'tir; `characters` bir tag'dir. Bir karakter seçildiğinde 1. katman Library inspector'ı açılır (08). 2. katman kabukta yer ayırmaz, MVP 1 kodu bunun için boş yüzey veya devre dışı menü göstermez.

## 00.1 · Project shell

**Artboard’lar**

- [ ] `00.1 · Project shell · Library active · 1440`
- [ ] `00.1 · Project shell · Background jobs · 1440`
- [ ] `00.1 · Project shell · Narrow · TBD`

### İçerik ve eylemler

Öneri: native macOS pencere/menü alanı; üst çalışma bağlamında Project adı ve klasör yolu, Open/Create/Close, AI Connection ve Jobs durum özeti. Kompakt proje navigasyonu: Library, Generate, Tilesets, Jobs, Art Direction. Import PNG bir eylemdir. Review ve Editor ilgili öğe üzerinden açılır; Export seçili Revision üzerinden; ayrı evrensel boş editor/export sayfası gerekmez.

İçerik başlığı aktif yüzeyi ve seçili öğeyi gösterir. Jobs özeti tamamlanmış/istenen aday, aksiyon gerektiren hata veya limit; arka planda üretim devam ederken galeri/yerel düzenleme açık kalır. Proje değiştirirken eski iş/selection olayları yeni projeye yansımaz. Project yokken 01.1 açılır; AI tanısı bu durumda da erişilebilir.

### Kısayollar ve dönüş (25 Aralık 2026)

- ⌘1–5 sekmeler, ⌘K arama, ⌘I Import PNG, ⌘O / ⇧⌘N / ⇧⌘W proje aç, oluştur, kapat, ⌘/ kısayol listesi. Durum çubuğundaki **Shortcuts** aynı listeyi açar.
- Escape bir düzeyi kapatır veya geri gider: menü ve pencere, Import, Export, Asset detayı, editör. Kaydedilmemiş iş varsa önce sorar.
- Jobs sekmesinin rozeti sekmenin köşesinde durur ve yalnız sayı gösterir; iş başlayınca veya bitince sekmeler yerinden oynamaz. Rozetin anlamı (`4 to review`) ipucunda ve ekran okuyucu açıklamasında yazar.
- Library araması tek yerdedir: başlık çubuğu. Library içinde ikinci arama alanı yoktur.

### Durumlar

- Dar pencerede navigasyon kısaltılır veya açılır; aktif Project, identity, Jobs ve AI durumu kaybolmaz.
- Native File menüsü ve görünür Open/Import eylemleri aynı davranışı çağırır. Klasör açma, aday seçme, iş iptali klavyeyle mümkün; kısayollar yukarıdadır.
- Uygulama ve çekirdek sürümü erişilebilir (03.04 ilk iskelette doğrudan pencere içeriği; final kabukta küçük About/diagnostics satırı yeterli).

**İlgili ticket’lar:** [03.04](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/04-desktop-walking-skeleton.md) · [21.03](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

## 00.2 · Editor shell

**Artboard’lar**

- [ ] `00.2 · Editor shell · Pixel art · 1440`
- [ ] `00.2 · Editor shell · HD · 1440`
- [ ] `00.2 · Editor shell · Inspector collapsed · TBD`

### İçerik ve eylemler

Öneri: üstte bağlam ve Source/Candidate/Revision kimliği; merkez canvas; bir kenarda araç seçimi, diğerinde bağlamsal kontrol inspector'ı; görünür zoom/1:1 ve gerçek ölçü satırı; onay ve iş durumu ulaşılabilir. Seçilen araç inspector içeriğini değiştirir, tüm kontroller aynı anda tuvale yığılmaz. HD ve pixel art aynı yerleşimden türetilir. Editörün gerçek davranışı [06](06-image-editor.md), onay [07](07-approval.md), yerel kayıt hatası [10](10-shared-dialogs-and-states.md).

### Durumlar

- Pixel art/HD, inspector açık/dar, geçici preview pending ve yazma engeli. 06.1 ve 10.2 instance’ları.

**İlgili ticket’lar:** [10.01](../../../specs/mvp-01-single-image-production/10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md)

## 00.3 · Independent availability

**Artboard’lar**

- [ ] `00.3 · Availability · AI disconnected local writable · 1440`
- [ ] `00.3 · Availability · AI connected project blocked · 1440` — 01.2 durum içeriğinin kabuk instance'ı.
- [ ] `00.3 · Availability · Worker reconnecting · 1440` — 10.4 durum göstergesinin kabuk instance'ı.
- [ ] `00.3 · Availability · No project AI available · 1440`

### İçerik ve eylemler

| Yerel durum | AI durumu | Görünen davranış |
| --- | --- | --- |
| Yazılabilir | Bağlı / uygun | Yerel + izinli AI eylemleri |
| Yazılabilir | Offline, oturum yok, araç yok, limit | Yerel araçlar, arama, import, onay, export etkin; AI Generate/Edit engeli ve neden; geçmiş adaylar incelenebilir |
| Yazılabilir | Araç ilk işte doğrulanacak | Kullanıcı açıklamayla ilk işi başlatabilir; "ready" garantisi yok |
| Yazma sahipliği alınamadı | Herhangi | Projeye yeni kayıt, Revision, AI isteği veya export yok; tekrar açma/başka proje; salt okunur mod taahhüt edilmez |
| Worker kurtarılıyor | Herhangi | Yerel işlem pending/engelli, yeniden bağlanma; AI auth hatası olarak gösterilmez |
| Proje yok | Herhangi | Aç/oluştur ve AI tanı; proje gerektiren iş yok |

AI durumu [02](02-ai-connection.md) ve limit [05.4](05-jobs-and-candidate-review.md#054--limit-ve-kurtarma) tarafından belirlenir. Worker durumu veya veri erişimi için [10](10-shared-dialogs-and-states.md). UI eylem uygunluğu core sonuçlarından gelir, frontend'de varsayılan başarılı durum yok.

### Durumlar

- Uygunluk matrisi ve 01.2/10.4/02.3/05.4 instance’ları; AI bağlıyken de yerel engel olabilir.

**İlgili ticket’lar:** [03.02](../../../specs/mvp-01-single-image-production/03-codex-connection/tickets/02-sign-in-with-chatgpt.md) · [04.02](../../../specs/mvp-01-single-image-production/04-projects/tickets/02-enforce-single-writer-ownership.md) · [05.01](../../../specs/mvp-01-single-image-production/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) · [21.02](../../../specs/mvp-01-single-image-production/21-offline-local-work/tickets/02-identify-ai-operations-that-require-a-connection.md)

## 00.4 · Subject workspace (MVP 2 genişleme sözleşmesi)

Bu bölüm MVP 2 konu yüzeylerinin ortak kabuktaki yerini tanımlar. Karakter kartının çizimleri [15.2 · Character card](../mvp-02-godot-game-assets/15-references-and-character.md#152--character-card) ve [15.3 · Direction views and animations](../mvp-02-godot-game-assets/15-references-and-character.md#153--direction-views-and-animations) checklist’lerinde izlenir.

### İçerik ve eylemler

- **Başlık:** konu adı ve kimliği, kamera açısı (bakış yönünden ayrı, 32), ortak Target Size ve Palette. Eylemler bölüme göre: Views → `Generate missing views`, Animations → `New animation`; ikisi de Generate'i bağlamla açar. Export seçili bölüm/öğeden.
- **Views:** sekiz yön pusula düzeninde (N üstte, S altta); her hücre gerçek ölçü önizlemesi, Asset/Revision kimliği ve durum: Approved, In review (Jobs bağlantısı), Set aside (`Regenerate this view`), Missing. Asimetrik ekipman (kalkan hangi kolda) ve ayna çevirmesinin garanti olmadığı uyarısı hücre durumunda görünür.
- **Animations:** her klip bir satır: ad, kare sayısı, süre/fps, yön kapsamı ve sekiz yön küçük önizlemesi. Satır seçilince inspector klibi seçili yönde oynatır, kare şeridini ve yön durumlarını gösterir; eylemler `Open in clip editor` (3. katman, 23), `Regenerate rejected direction`, `Export SpriteFrames`.
- **Overview / Portraits / Equipment:** aynı ızgara bileşeniyle bağlı Asset'leri gösterir; yeni poz veya renk varyantı ayrı Asset olarak eklenir (GLOSSARY: Asset, Variant).

### Durumlar

- Yön/klip Review'da beklerken hücre kilitli değil, yalnız "In review" rozetli; AI bağlı değilken yeniden üretim eylemleri 00.3 matrisine göre devre dışı ve nedenli.

**İlgili spec'ler (MVP 2):** [22](../../../specs/mvp-02-godot-game-assets/22-animation-generation/spec.md) · [23](../../../specs/mvp-02-godot-game-assets/23-clip-editing/spec.md) · [31](../../../specs/mvp-02-godot-game-assets/31-character-card/spec.md) · [32](../../../specs/mvp-02-godot-game-assets/32-direction-views/spec.md) · [33](../../../specs/mvp-02-godot-game-assets/33-multi-direction/spec.md)

**Spec:** [03](../../../specs/mvp-01-single-image-production/03-codex-connection/spec.md) · [04](../../../specs/mvp-01-single-image-production/04-projects/spec.md) · [05](../../../specs/mvp-01-single-image-production/05-generation-jobs/spec.md) · [21](../../../specs/mvp-01-single-image-production/21-offline-local-work/spec.md) · [teknoloji yığını](../../../tech-stack.md).
