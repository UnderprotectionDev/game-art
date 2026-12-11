# 01 — Manual Cleanup

**What to build:** Kullanıcı silgiyle kalıntıları temizler ve adımlarını geri alabilir.

**Blocked by:**

- [07.01 Single PNG Import](../../07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.
- [13.01 Approve a New Asset](../../13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.

**Status:** completed — local acceptance verified (11 Dec 2026)

- [x] Kullanıcı bir PNG'deki istenmeyen kenar kalıntısını siler, son hareketi geri alır ve yeni AI işi oluşmadığını, Source ile onaylı Revision'ın değişmediğini görür.
- [x] Geri alma son silme hareketindeki RGBA değerlerini geri getirir.

## Teslim ve kabul kanıtı — 11 Aralık 2026

- Image Editor’da import Candidate, uygun hazırlanmış yerel Candidate ve aktif Revision üzerinde **Manual cleanup** yerel aracı açılır. 1 px Eraser, ortak Canvas 2D viewer’ın mevcut Fit/1:1/zoom ve scroll davranışını kullanır. Pointer capture bir sürüklemenin noktalarını görüntü-piksel koordinatlarında toplar; ara noktalar Rust sınırından ayrı ayrı geçmez. Undo klavye ile de çalışır; hareket yoksa devre dışıdır. İşlem hatasında son geçerli taslak korunur.
- Açık taslakta TanStack Store yalnız araç seçimini, komut girdisi olan hareket listesini ve son başarılı core önizlemesini tutar. Rust doğrulanmış seçili sonucun PNG’sinden hareketleri yeniden uygular, çizgi boyunca alfa değerini sıfırlar (gizli RGB korunur); Undo bir tam hareketi çıkarır ve aynı değişmez girdiden RGBA’yı yeniden hesaplar. Son hareket geri alındığında özgün PNG byte’ları döner. 8 ve 16 bit RGBA korunur. Sınır dışı hareket ve işlem bütçesi doğrulanır.
- **Apply cleanup** yalnız gözden geçirilen PNG hash'i yeniden hesaplanıp eşleştiğinde yeni Candidate ve sürümlü `manualCleanup` yerel Generation Record’u atomik yayınlar. Her hareket için kalıcı kayıt yoktur. Kaydedilmiş Candidate yeniden okunabilir; mevcut onay akışı exact PNG’yi yeni Asset veya ilgili aktif Revision için düzeltme olarak yayımlar. Önceki Source/Candidate/Revision, eşik öncesi PNG ve AI Job/Attempt kayıtları değişmez. Hazırlanması gereken pixel art girdisi doğrudan onaylanabilir temizleme sonucu olarak yayımlanmaz.
- Sahiplik: Rust `editing`/asset approval ve `storage/project_files` piksel, soy ve yayın sahibi; napi-rs AsyncTask yalnız açık Project lease’iyle işi taşıyor. Zod/oRPC komutları Project ve Result kimliği, hareket koordinatları, doğrulanmış PNG önizlemesi ve metadata taşır. UI mevcut Base UI bileşenleri, TanStack Query/Store, callback-ref canvas denetleyicisi ile sınırlandı; bağımlılık veya UI SDK değişikliği yoktur. CI `pixel-regression` işine `manual_cleanup` ve UI test path’i eklendi.
- Rust `manual_cleanup` (4/4): aynı PNG üzerinde çok noktalı tek hareket, üst üste binen ikinci hareket, iki Undo, tam RGBA/16 bit/hidden RGB, 14. fazın mevcut knight fixture’ı ile arka plan sonucu ve korunmuş PNG’nin değişmezliği, stale preview ve geçersiz koordinat reddi, kesin onay bytes’ı ve Project yeniden açılışı. Yerel Job journal boş kaldı. TS/Rust ortak fixture, oRPC başarı ve 7 typed hata kodu, RTL sahte oRPC ile offline sürükleme/klavye Undo ve hata sonrası tekrar deneme geçti. TDD’de ilk core, sözleşme ve renderer testleri eksik özellik nedeniyle red, uygulama sonrasında green oldu.
- İmzasız macOS arm64 paketinde gizli/non-activating Electron (Chromium offline) gerçek Main → preload → utility process → Rust addon yolunda silme sürüklemesi ve Undo; önce/sonra/geri alınan canvas pikselleri, kayıtsız taslakta dosya sayısı, Apply sonrası yeni Candidate, aynı Asset’e yeni Revision, önceki Revision ve Source byte’ları, boş Job listesi, çağrılmamış sahte provider ve Axe denetimi doğrulandı. Gerçek AI, imzalı dağıtım, fiziksel ekran 1:1 ve OS düzeyinde fiziksel bağlantı kesintisi bu yerel koşuda yapılmadı.

**Doğrulama:** `bun run verify` (230 Vitest, 25 report testi, Rust fmt/Clippy/workspace testleri), `bun run package:smoke`, `bun run knip` ve `bun run workflow:lint` geçti. İlk tam gizli paket koşusu 20 başarılı, 1 dev-only atlandı, 2 Axe landmark-unique hatası verdi (birden çok sonuçta aynı Manual cleanup bölge adı). Candidate kimliğine göre benzersiz bölge adı düzeltildi; yeniden paketlenen uygulamada `manual-cleanup`, `palette-lock`, `pixel-grid` E2E testleri 3/3 geçti. İlk tam koşunun diğer 20 testi başarılıdır; düzeltme sonrası tüm 23 test tek bir koşuda tekrarlanmadı. Mevcut kullanılmayan Rayon manifest uyarısı / Knip yapılandırma önerileri korundu.

[Phase Specification](../spec.md)
