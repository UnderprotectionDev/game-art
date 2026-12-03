# 00 · Shared Shell

Ortak: [DS](../design-system.md) · [Durumlar](10-shared-dialogs-and-states.md). Önerilen kompozisyon, Paper'da seçilecek; domain modülleri navigasyon maddesi değildir.

**Yüzey sınırı:** 00.1 ve 00.2 aynı masaüstü pencere kabuğunun normal ve editör kompozisyonlarıdır. 00.3, bağımsız AI/yerel durumların bu kabuktaki gösterimidir; ayrı navigasyon ekranı değildir. Editor araçları 06, AI tanı içeriği 02, ortak hata içeriği 10 tarafından tanımlanır.

| Ekran | Ne çizilir |
| --- | --- |
| 00.1 · Project shell | Yerel proje kimliği, çalışma alanı, navigasyon |
| 00.2 · Editor shell | Görsel odaklı geniş viewport, araçlar ve inspector |
| 00.3 · Independent availability | AI, yerel sahiplik ve worker durumları |

## 00.1 · Project shell

**Artboard’lar**

- [ ] `00.1 · Project shell · Library active · 1440`
- [ ] `00.1 · Project shell · Background jobs · 1440`
- [ ] `00.1 · Project shell · Narrow · TBD`

### İçerik ve eylemler

Öneri: native macOS pencere/menü alanı; üst çalışma bağlamında Project adı ve klasör yolu, Open/Create/Close, AI Connection ve Jobs durum özeti. Kompakt proje navigasyonu: Library, Generate, Jobs, Art Direction. Import PNG bir eylemdir. Review ve Editor ilgili öğe üzerinden açılır; Export seçili Revision üzerinden; ayrı evrensel boş editor/export sayfası gerekmez.

İçerik başlığı aktif yüzeyi ve seçili öğeyi gösterir. Jobs özeti tamamlanmış/istenen aday, aksiyon gerektiren hata veya limit; arka planda üretim devam ederken galeri/yerel düzenleme açık kalır. Proje değiştirirken eski iş/selection olayları yeni projeye yansımaz. Project yokken 01.1 açılır; AI tanısı bu durumda da erişilebilir.

### Durumlar

- Dar pencerede navigasyon kısaltılır veya açılır; aktif Project, identity, Jobs ve AI durumu kaybolmaz.
- Native File menüsü ve görünür Open/Import eylemleri aynı davranışı çağırır. Klasör açma, aday seçme, iş iptali klavyeyle mümkün; kısayollar Paper'da seçilir.
- Uygulama ve çekirdek sürümü erişilebilir (03.04 ilk iskelette doğrudan pencere içeriği; final kabukta küçük About/diagnostics satırı yeterli).

**İlgili ticket’lar:** [03.04](../../../specs/1-mvp/03-codex-connection/tickets/04-desktop-walking-skeleton.md) · [21.03](../../../specs/1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

## 00.2 · Editor shell

**Artboard’lar**

- [ ] `00.2 · Editor shell · Pixel art · 1440`
- [ ] `00.2 · Editor shell · HD · 1440`
- [ ] `00.2 · Editor shell · Inspector collapsed · TBD`

### İçerik ve eylemler

Öneri: üstte bağlam ve Source/Candidate/Revision kimliği; merkez canvas; bir kenarda araç seçimi, diğerinde bağlamsal kontrol inspector'ı; görünür zoom/1:1 ve gerçek ölçü satırı; onay ve iş durumu ulaşılabilir. Seçilen araç inspector içeriğini değiştirir, tüm kontroller aynı anda tuvale yığılmaz. HD ve pixel art aynı yerleşimden türetilir. Editörün gerçek davranışı [06](06-image-editor.md), onay [07](07-approval.md), yerel kayıt hatası [10](10-shared-dialogs-and-states.md).

### Durumlar

- Pixel art/HD, inspector açık/dar, geçici preview pending ve yazma engeli. 06.1 ve 10.2 instance’ları.

**İlgili ticket’lar:** [10.01](../../../specs/1-mvp/10-pixel-grid-scaling/tickets/01-correct-the-pixel-grid.md)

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

**İlgili ticket’lar:** [03.02](../../../specs/1-mvp/03-codex-connection/tickets/02-sign-in-with-chatgpt.md) · [04.02](../../../specs/1-mvp/04-projects/tickets/02-enforce-single-writer-ownership.md) · [05.01](../../../specs/1-mvp/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) · [21.02](../../../specs/1-mvp/21-offline-local-work/tickets/02-identify-ai-operations-that-require-a-connection.md)

**Spec:** [03](../../../specs/1-mvp/03-codex-connection/spec.md) · [04](../../../specs/1-mvp/04-projects/spec.md) · [05](../../../specs/1-mvp/05-generation-jobs/spec.md) · [21](../../../specs/1-mvp/21-offline-local-work/spec.md) · [teknoloji yığını](../../../tech-stack.md).
