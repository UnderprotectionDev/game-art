# GameArtCraft — Özellik havuzu

Bu dosya bir seçenek havuzudur; seçilen özellikler [MVP 1–5 PRD’lerinde](../prd/vision.md#belgeler) yer alır. Seçili 16 referansın özellikleri tekilleştirilerek kullanım alanlarına göre toplandı; ayrıntılı kanıtlar [araştırma arşivinde](research.md) korunur.

- Her madde `GEN-001` gibi sabit bir kimlikle anılır. Kutular işaretlenmez. Eski ve birleştirilmiş kimliklerin karşılıkları dosyanın sonundadır.
- Referanslar örneklerdir, eksiksiz destek matrisi değildir. Beta, erken erişim, tanıtım veya harici araç ayrımları ilgili maddede belirtilir.
- Üretim kalitesi ve gerçek motor entegrasyonu uygulamalı olarak ölçülmedi.

## İçindekiler

- [1. Görsel üretim](#1-görsel-üretim)
- [2. Animasyon](#2-animasyon)
- [3. Asset düzenleme ve teknik hazırlık](#3-asset-düzenleme-ve-teknik-hazırlık)
- [4. Proje bağlamı ve Second Brain](#4-proje-bağlamı-ve-second-brain)
- [5. Asset kütüphanesi ve dosya yönetimi](#5-asset-kütüphanesi-ve-dosya-yönetimi)
- [6. Üretim işleri ve otomasyon](#6-üretim-işleri-ve-otomasyon)
- [7. Dışa aktarım ve entegrasyonlar](#7-dışa-aktarım-ve-entegrasyonlar)
- [8. Komşu kapsam](#8-komşu-kapsam)

---

## 1. Görsel üretim

- [ ] **GEN-001 — Metinden görsel.** Prompt ve teknik ölçülerden statik asset.
  - **Yaklaşım / sınır:** OhMyGame (beta) pixel presetleri prompt kısıtıdır, kesin grid garantisi değildir.
  - **Referans:** PixelLab, SpriteCook, Scenario, Layer, Gamelabs, Aimagica, Codex Asset Forge, Spritewright; OhMyGame (beta) sağlayıcı üzerinden.
- [ ] **GEN-002 — Referanstan görsel.** Girdi görseliyle konu, stil, kompozisyon veya poz kontrolü.
  - **Yaklaşım / sınır:** Birden çok referans ile stil, konu ve kompozisyonu ayrı kontrol etme. Retro Diffusion My Styles web/API sınırları farklıdır.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Retro Diffusion, Scenario, Gamelabs, Aimagica.
- [ ] **GEN-003 — Eskizden üretim.** Kabataslak çizimi bitmiş görsele dönüştürme.
  - **Yaklaşım / sınır:** Scenario Live ve Layer gerçek zamanlı eskiz/çizimden görsel üretme de sunuyor.
  - **Referans:** SpriteLab, Scenario, Layer, Gamelabs.
- [ ] **GEN-004 — Karakter, yaratık ve NPC.** Tam boy, sprite ve varyant.
  - **Yaklaşım / sınır:** Kreatür ve bestiary konseptleri dahil; portre ve first-person öğeleri ayrı seçimlerdir.
  - **Referans:** PixelLab, SpriteCook, Aimagica, Layer.
- [ ] **GEN-005 — Obje ve item.** Prop, ekipman, silah, loot ve ikon seti.
  - **Referans:** SpriteLab, SpriteCook, Sprixen, Aimagica.
- [ ] **GEN-006 — Konsept art ve key art.** Farklı sanat tarzlarıyla illüstrasyon, tema ve dünya görselleri.
  - **Referans:** Scenario, Layer, Ludo.ai, Aimagica.
- [ ] **GEN-007 — UI kit.** Buton, panel, çerçeve, bar, durum ve mockup üretimi.
  - **Yaklaşım / sınır:** SpriteCook: konsept → sheet → dilimleme → isim → motor paketi; 9-slice EDIT-012. SpriteLab erken erişim: HD/pixel, mockup ve durumlar. Codex Asset Forge normal/cooldown/disabled manifesti.
  - **Referans:** PixelLab, SpriteLab (erken erişim), SpriteCook, Kitforge2D (tanıtım; canlı test yok), Codex Asset Forge, Ludo.ai.
- [ ] **GEN-008 — VFX.** Büyü, parçacık, patlama, duman ve hareketli efekt.
  - **Yaklaşım / sınır:** PixelLab yönlü projektil, Sprixen 43 efekt ailesi ve WebM; Gamelabs yarı saydam kenar; Kitforge2D kare hizalama tanıtımı.
  - **Referans:** PixelLab, Sprixen, Ludo.ai, Gamelabs, Kitforge2D (tanıtım; canlı test yok).
- [ ] **GEN-009 — Çevre ve arka plan.** Sahne, bina, landmark ve çevre illüstrasyonu; modüler oda kitleri GEN-022, katman/parallax EDIT-015 kapsamındadır.
  - **Referans:** SpriteLab, PixelLab, Ludo.ai, Gamelabs, Aimagica, Layer, Sprite AI, Kitforge2D (tanıtım).
- [ ] **GEN-010 — Tileset / seamless texture.** Top-down, izometrik, platformer, hex; kenar birleştirme.
  - **Yaklaşım / sınır:** 15 köşe / 17 kenar, 47 blob geçiş, Wang ve izometrik/hex düzenleri; tek tile ve varyasyon. Kitforge2D 47 hücre tanıtımı, gerçek JSON test edilmedi. Ortak terrain tabanı EDIT-021 özel bağımlılık mekanizmasıdır.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Retro Diffusion, SpriteForge, Ludo.ai, Layer, Gamelabs, Kitforge2D (tanıtım).
- [ ] **GEN-011 — Pixel font.** Bitmap font atlası, bazı araçlarda TTF.
  - **Yaklaşım / sınır:** PixelLab atlas + TTF; referansların çıktı formatları aynı değildir.
  - **Referans:** PixelLab, SpriteLab, Sprite AI.
- [ ] **GEN-012 — Teknik texture haritaları.** Normal, height, roughness, AO.
  - **Referans:** PixelLab, Sprite AI, SpriteForge, Ludo.ai, Layer.
- [ ] **GEN-013 — Görünüm ve yön.** 4/8 yön, camera/facing ayrımı, turnaround ve izometrik.
  - **Yaklaşım / sınır:** PixelLab Pro Flash 2 veya 8; 2 yön basit ayna değil. Gamelabs kamera, projeksiyon (perspektif/ortografik/izometrik) ve öznenin baktığı yönü ayrı kaydeder. Ludo.ai ve Sprixen ayrıca 3D rig/render rotası kullanır.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprite AI, Gamelabs, Ludo.ai (Directional Sprites beta), Scenario.
- [ ] **GEN-014 — Statik asset varyantları ve reskin.** Tema, renk, kıyafet, poz, hava/mevsim varyantları ve mevcut asset’i proje stiline uyarlama; animasyon reskin ANI-019 kapsamındadır.
  - **Yaklaşım / sınır:** Layer mevsim/saat/hava durumu; SpriteLab tema reskin; SpriteForge en az üç temsil sprite’ından stil uyarlama; PixelLab style_character_id.
  - **Referans:** SpriteLab, Sprite AI, SpriteCook, Layer, Aimagica, SpriteForge, PixelLab.
- [ ] **GEN-015 — Paket / toplu üretim.** Bir brief'ten birbiriyle uyumlu asset seti.
  - **Referans:** SpriteLab, SpriteForge, Sprixen, Codex Asset Forge, Scenario.
- [ ] **GEN-016 — Üretim yetenek kataloğu.** Model/iş türüne göre desteklenen boyut, yön, kare ve kalite seçenekleri; maliyet keşfi JOB-009 kapsamındadır.
  - **Referans:** PixelLab, SpriteCook, Sprite AI.
- [ ] **GEN-017 — Ölçü, piksel grid’i ve izometrik yerleşim.** Native grid, tam üretim ölçüsü, izometrik footprint, yükseklik ve taban pivotu; kamera/facing GEN-013, sonradan ölçeklendirme EDIT-027 kapsamındadır.
  - **Yaklaşım / sınır:** SpriteLab native/exact/crisp; izometrik 2:1, footprint, metreyle yükseklik ve taban pivotu. PixelLab standard gövde ölçüsü ile v3/pro canvas ölçüsü farklıdır.
  - **Referans:** SpriteLab, PixelLab, Gamelabs.
- [ ] **GEN-018 — Aksesuar / giysi katmanları.** Ana karakter sheet’i ile hizalı ekipman, saç, kıyafet çıktıları.
  - **Yaklaşım / sınır:** Mevcut sheet gridine uyan ayrı ekipman katmanı; Wardrobe henüz erken erişim. PixelLab kıyafet aktarımı farklıdır.
  - **Referans:** SpriteLab Wardrobe (Dragonlord erken erişim); PixelLab kıyafet aktarımı farklı bir mekanizma.
- [ ] **GEN-019 — Tekrar kullanılabilir VFX elemanları.** Projeye ait bitmap parçalarından sonraki efektleri oluşturma.
  - **Referans:** Sprixen.
- [ ] **GEN-020 — Render modu ve sanat türü.** Pixel art, HD ve diğer 2D sanat türlerine göre üretim modu seçimi.
  - **Yaklaşım / sınır:** Hazır tema ve stil şablonları CTX-020 kapsamındadır; render modu ile tema seçimi farklıdır.
  - **Referans:** SpriteCook, SpriteLab, Gamelabs, Aimagica, Layer.
  - **PRD notu:** PRD geniş 2D sanat kapsamını zaten kabul ediyor.
- [ ] **GEN-021 — First-person el ve tutulan nesne.** FPS veya dungeon crawler için alttan görünen el ve eldeki ekipman.
  - **Referans:** Kitforge2D (tanıtım), Retro Diffusion (FPS silah stili).
- [ ] **GEN-022 — Oda ve modüler bina kitleri.** Oda, ayrılabilir mobilyalar, yol ve bağlantılı yapı parçalarını set olarak üretme.
  - **Referans:** PixelLab; Sprixen (3D kit; komşu kapsam).
- [ ] **GEN-023 — Portre ve ifade seti.** Diyalog portresi ve bir karakterin farklı yüz ifadeleri.
  - **Referans:** SpriteLab, PixelLab, Layer, Scenario.
- [ ] **GEN-024 — Prompt düzenleme ve kontrol.** Prompt genişletme, seed ve negatif prompt gibi modelin desteklediği üretim kontrolleri.
  - **Referans:** Retro Diffusion (negative alanı işlenmiyor), PixelLab (Pro Flash seed), Spritewright (brief genişletme), SpriteLab (prompt yeniden yazımı), Codex Asset Forge (GenerationSpec).
  - **PRD notu:** Teknik deneylerde App-server native seed/negatif prompt desteği doğrulanmadı; yerel varyasyon seed’i ve prompt dönüşümü ayrı.
- [ ] **GEN-025 — Model ve kalite kademesi.** İşe uygun üretim modeli, hızlı taslak ve yüksek kalite kademesi seçme.
  - **Referans:** SpriteLab (Epic/Mythic), SpriteForge, Ludo.ai, SpriteCook, Layer.
  - **PRD notu:** PRD GPT Image kullanımını belirliyor; alternatif model seçimi kabul edilmiş kapsam değil.
- [ ] **GEN-026 — Çoklu aday üretimi.** Bir brief için aynı işte birden fazla alternatif üretme ve aday sayısı belirleme.
  - **Yaklaşım / sınır:** Aday sayısı üretimde belirlenir; sonuçların kabulü LIB-010 kapsamındadır.
  - **Referans:** PixelLab, SpriteLab, Sprixen, Gamelabs, Codex Asset Forge.
- [ ] **GEN-027 — Eşya ve karakter birleştirme.** Ayrı karakter ve eşya görsellerini tek sprite üzerinde birleştirme.
  - **Referans:** SpriteLab, Sprite AI Combine.
- [ ] **GEN-028 — Aşamalı görsel üretimi ve canlı çizim.** Siluet → detay → rötuş gibi aşamalarla oluşturma ve çizim ilerlemesini gösterme.
  - **Referans:** SpriteForge.
- [ ] **GEN-029 — AI harita üretimi.** Arazi, su, bina ve çevre bileşenlerini kullanarak harita üretme; manuel düzenleme EDIT-014.
  - **Referans:** PixelLab, Sprixen, SpriteForge.
- [ ] **EDIT-021 — Bağlantılı terrain geçişleri.** Ayrı üretilen arazi geçiş setlerinin aynı taban tile kimliğini paylaşması ve tutarlı birleşmesini sağlama.
  - **Yaklaşım / sınır:** PixelLab kaynak tile kimliği ile bağımlılık kurar. GEN-010 temel tileset üretimi, bu madde farklı setler arasındaki bağlantılı üretimdir.
  - **Referans:** PixelLab.

## 2. Animasyon

- [ ] **ANI-001 — Hareket presetleri.** Idle, walk, run, jump, attack, hurt, death.
  - **Yaklaşım / sınır:** OhMyGame (beta) presetleri statik sheet promptlarıdır, gerçek animasyon veya kare tutarlılığı garantisi değildir.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Retro Diffusion, Sprite AI, OhMyGame (beta; prompt tabanlı preset).
- [ ] **ANI-002 — Serbest animasyon promptu.** Özel hareket tarifi.
  - **Referans:** PixelLab (metinden animasyon v3; PixMiniMax beta), Sprite AI, Retro Diffusion, Ludo.ai, Gamelabs.
- [ ] **ANI-003 — Görselden video.** Statik asset'ten hareketli klip üretme.
  - **Referans:** Scenario, Layer, Sprixen, Gamelabs, Ludo.ai.
- [ ] **ANI-004 — Hareket referansı / aktarımı.** Başka animasyondan veya videodan hareket almak.
  - **Referans:** PixelLab, Ludo.ai, Layer.
- [ ] **ANI-005 — Anahtar kare ve kare promptu.** Başlangıç/orta/bitiş kareleri, kare referansları ve kareye özel tarif; seçili kareyi yeniden üretme.
  - **Referans:** Ludo.ai, Scenario (ilk/son kare), SpriteCook (kare referansı ve prompt).
- [ ] **ANI-006 — Gövde şablonu ve iskelet yönlendirmeli kare üretimi.** Gövde arketipi, poz şablonu veya iskelet üzerinden kare üretimi.
  - **Yaklaşım / sınır:** PixelLab custom gövde şablon klibini/skeleton-v3 kullanımını kısıtlar. SpriteForge yalnız base pose ve önceki kare bağlamı sunar; rig yok. 3D rig/render ADJ-001 ve ADJ-002.
  - **Referans:** PixelLab (skeleton v3 beta), Sprixen (gövde arketipi).
- [ ] **ANI-007 — Çok yönlü animasyon.** Aynı karakterin görünüm × hareket setleri.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Ludo.ai.
- [ ] **ANI-008 — Animasyon kare seçimi ve sıralama.** Kareyi seçme, kapatma, silme, sıralama ve görünürlük ayarı.
  - **Referans:** SpriteLab, SpriteCook, Spritewright, Kitforge2D (4–30 kare seçimi tanıtımı).
- [ ] **ANI-009 — Timeline ve onion skin editörü.** Kare timeline’ında kaynak/crop, kareye özgü süre ve komşu kare önizlemesi.
  - **Yaklaşım / sınır:** Gamelabs sheet tek raster dokümanı, bağımsız kare timeline değil. Kare seçimi ANI-008 kapsamındadır.
  - **Referans:** SpriteLab, SpriteCook, Sprite AI, SpriteForge, Spritewright; Sprixen (gelişmiş editör yol haritası).
- [ ] **ANI-010 — Animasyon oynatma ve döngü.** Oynatma FPS’i, loop düzeltme, tek oynatma ve ping-pong.
  - **Yaklaşım / sınır:** Spritewright tek oynatma ve ping-pong; Ludo.ai Fix Loop.
  - **Referans:** Ludo.ai, Gamelabs, Spritewright, Sprixen, SpriteLab, SpriteForge, Kitforge2D (tanıtım).
- [ ] **ANI-011 — Animasyon kare hizalama ve pivot.** Ayak hattı, anchor offset/scale, güvenli alan ve kareler arası konum tutarlılığı.
  - **Yaklaşım / sınır:** SpriteCook framing ve güvenli alan; Sprixen stabilize/tighten/normalize; Spritewright anchor offset/scale; Kitforge2D ok tuşuyla kare kaydırma tanıtımı.
  - **Referans:** SpriteLab, SpriteCook, Sprixen, Ludo.ai, Spritewright, Kitforge2D (tanıtım; canlı test yok).
- [ ] **ANI-012 — Sprite sheet oluşturma.** Animasyon karelerini grid/atlas biçiminde paketleme; hücre ölçüsü ve padding. Karışık sheet dilimleme EDIT-011 kapsamındadır.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Retro Diffusion, Sprite AI, Ludo.ai, Gamelabs, Spritewright.
- [ ] **ANI-014 — Dudak senkronu.** Portre/ifadenin sesle hareket etmesi.
  - **Referans:** PixelLab, Layer.
- [ ] **ANI-017 — Hareket setleri ve animasyon paketleri.** Kaynak karaktere bağlı adlandırılmış poz/hareketler, ayrı üretim run’ları ve paket metadata’sı.
  - **Yaklaşım / sınır:** SpriteCook kaynak/animasyon run/sonuç ID; Sprixen guard ve adlandırılmış poz/move seti; OhMyGame (beta) Action Set ayrı statik node’lardan oluşur.
  - **Referans:** SpriteCook, Sprixen, OhMyGame (beta; ayrı statik sheet node’ları), SpriteForge, Ludo.ai, PixelLab.
- [ ] **ANI-018 — Videodan spritesheet dönüşümü.** Video trim, FPS, grid, padding, chroma ve kenar temizleme.
  - **Yaklaşım / sınır:** Video klibini kes, FPS ile kare çıkar, padding/grid/alpha kontrol et. Gamelabs chroma ve kenar temizliği sözleşmesi ayrıntılıdır.
  - **Referans:** Gamelabs, Ludo.ai.
- [ ] **ANI-019 — Animasyon reskin ve kıyafet aktarımı.** Var olan hareketi koruyarak görünüm, karakter veya kıyafeti değiştirme.
  - **Referans:** SpriteCook, PixelLab.
- [ ] **ANI-020 — UI öğesi animasyonu.** Blink, spin, shine, float gibi ikon/buton hareketleri.
  - **Referans:** Kitforge2D (11 hareket tanıtımı).
- [ ] **ANI-021 — Ara kare üretimi ve interpolasyon.** Mevcut kareler arasında yeni kareler üreterek hareketi yumuşatma.
  - **Referans:** PixelLab, Layer, Sprixen (smoothFrames).
- [ ] **ANI-022 — Spine ve kemik animasyonu çıktısı.** Düzenlenebilir 2D iskelet rig’i ve hareketlerin Spine formatına aktarılması.
  - **Referans:** Layer (ajan üzerinden; native editör doğrulanmadı).

## 3. Asset düzenleme ve teknik hazırlık

- [ ] **EDIT-001 — Prompt ile düzenleme.** Mevcut görseli doğal dille değiştirme.
  - **Referans:** Scenario, Layer, PixelLab, SpriteLab, SpriteCook, Gamelabs, Ludo.ai.
- [ ] **EDIT-002 — Maskeli inpaint ve bölge koruma.** Seçili bölgeyi yeniden üretirken maske dışı pikselleri koruma.
  - **Yaklaşım / sınır:** SpriteLab/Sprite AI koruma iddiası gerçek bayt karşılaştırmasıyla test edilmedi.
  - **Referans:** PixelLab, SpriteLab, Sprite AI, Scenario, Gamelabs, Ludo.ai; Layer (koruma belgelenmiş, piksel düzeyinde eşitlik test edilmedi).
- [ ] **EDIT-004 — Outpaint / yeniden kadraj.** Tuvali genişletme ve yeni içeriği üretme.
  - **Referans:** Retro Diffusion, Scenario, Layer, Gamelabs.
- [ ] **EDIT-005 — AI ile arka plan kaldırma.** Model tabanlı nesne ayırma ve şeffaf cutout oluşturma.
  - **Yaklaşım / sınır:** Chroma-key ve alpha eşiği EDIT-026 kapsamında.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Retro Diffusion, Sprite AI, Layer, Ludo.ai, OhMyGame (beta).
- [ ] **EDIT-006 — Segmentasyon ve katman ayırma.** Karakter/obje/arka planı ayrı katmanlara taşıma.
  - **Yaklaşım / sınır:** Layer görseli ayrı katmanlara ayırır; Scenario katman ayırma. Parallax EDIT-015, PSD/PNG katman teslimi EXP-010.
  - **Referans:** Layer, Scenario.
- [ ] **EDIT-007 — Katmanlı manuel editör.** Fırça, silgi, dolgu, katman, seçim (dikdörtgen/magic wand, tolerance, feather), taşıma, crop, rotate, flip ve ölçek.
  - **Yaklaşım / sınır:** Gamelabs fırça, silgi, dolgu, seçim, feather, layer blend ve opaklık; SpriteCook RotSprite, timeline ve seçimi AI ile yeni katmana düzenleme.
  - **Referans:** SpriteLab, SpriteCook, Sprite AI, SpriteForge, Gamelabs, PixelLab (Pixelorama web editörü).
- [ ] **EDIT-008 — Piksel grid düzeltme.** Var olan görseli gerçek piksel grid’ine dönüştürme, grid tespiti ve onarım.
  - **Yaklaşım / sınır:** Grid bulma/onarımı, piksel presetlerinin kesin teknik garantiden ayrı tutulması.
  - **Referans:** PixelLab, SpriteLab, Retro Diffusion, Sprite AI, SpriteForge, Spritewright, Scenario, Ludo.ai.
- [ ] **EDIT-009 — AI upscale ve detay artırma.** Model ile çözünürlük ve görsel detay artırma; deterministik ölçeklendirme EDIT-027.
  - **Referans:** Scenario, Layer, Ludo.ai.
- [ ] **EDIT-010 — Palet ve renk araçları.** Palet çıkarma, azaltma, renk değiştirme/aktarma ve eşleme.
  - **Yaklaşım / sınır:** SpriteLab 1–40 sprite üzerinde geri alınabilir palet eşitlemesi; Spritewright OKLab renk eşleme; Retro Diffusion renk azaltma.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Retro Diffusion, Sprite AI, SpriteForge, Spritewright.
- [ ] **EDIT-011 — Sheet dilimleme ve bileşen çıkarma.** Karışık asset sheet’ini grid veya düzensiz bölgelere ayırma; saydam bileşenleri ayrı asset olarak çıkarma.
  - **Referans:** Codex Asset Forge (Smart Split), SpriteCook (auto-slice), SpriteLab, Sprite AI, Spritewright, Ludo.ai.
- [ ] **EDIT-012 — UI 9-slice.** Ölçeklenebilir panel/buton sınırları tanımlama.
  - **Yaklaşım / sınır:** Codex Asset Forge dört sınır yüzdesini JSON’a yazar, gerçek motor nine-patch davranışı doğrulanmadı.
  - **Referans:** SpriteLab (erken erişim), SpriteCook, Codex Asset Forge (sınır metadata’sı).
- [ ] **EDIT-013 — Tile önizleme / editör.** Tekrarlama, dikiş, bağlantı, geçiş ve boyama testi.
  - **Referans:** SpriteLab, SpriteCook, Sprite AI, SpriteForge, Ludo.ai, Gamelabs, Kitforge2D (tanıtım).
- [ ] **EDIT-014 — Manuel harita editörü.** Terrain, overlay, prop, grid ve sahne organizasyonu; side-scroll segment ekleme, sıralama ve birleştirme.
  - **Yaklaşım / sınır:** AI harita üretimi GEN-029; SpriteForge ayrı Wang/platformer tileset editörü sunar (EDIT-013).
  - **Referans:** PixelLab, Sprixen, Gamelabs.
- [ ] **EDIT-015 — Parallax katmanları.** Görseli derinlik katmanlarına ayırma, boşluk doldurma ve paralaks önizlemesi.
  - **Referans:** Sprixen, Ludo.ai, Gamelabs, Kitforge2D (tanıtım; canlı test yok).
- [ ] **EDIT-016 — Asset kalite kontrolü ve teknik doğrulama.** Format, dosya boyutu, alpha/opaque bounds, pixel grid, loop, eksik asset ve hedef motor teslim uyumunu kontrol etme.
  - **Yaklaşım / sınır:** Spritewright teknik inceleme metadata’sı ve checksum; Ludo eksik asset manifesti ve loop kontrolü. Collider tanımlama EDIT-029, gerçek motor sonucu test edilmedi.
  - **Referans:** SpriteLab (lint), SpriteForge (AI pixel art checker), Spritewright, Ludo.ai Toolbox.
- [ ] **EDIT-017 — Çevrimdışı yardımcı araç seti.** Üretim servisine gerek duymayan çevrimdışı yardımcı işlemleri tek çalışma ortamında sunma.
  - **Yaklaşım / sınır:** Ludo.ai 32 çevrimdışı CLI aracı. Hesapsız erişim her zaman çevrimdışı demek değildir; SpriteLab/SpriteForge/SpriteCook araçları için işlem bazında yerellik kontrol edilmeli. PixelLab barındırılan workbench’i çevrimdışı örnek değildir.
  - **Referans:** Ludo.ai Toolbox, Retro Diffusion (yerel Pixel Art Fixer), SpriteLab (yerel araçlar), SpriteForge (hesapsız editör), SpriteCook (manuel editör).
- [ ] **EDIT-018 — Manuel sprite temizliği.** Küçük kalıntı, grid ve frame çizgilerini kaldırma, silgi, undo.
  - **Yaklaşım / sınır:** Spritewright 4–160 px silgi, 12 adım undo ve PNG yeni sürüm kaydı.
  - **Referans:** Spritewright (tam katman editörü değil).
- [ ] **EDIT-019 — Işık ve görsel relight.** Var olan görselde ışık yönü ve aydınlatmayı değiştirme.
  - **Yaklaşım / sınır:** Statik reskin GEN-014; metin işleme EDIT-028.
  - **Referans:** Layer.
- [ ] **EDIT-020 — Tile türev güncelliği.** Kaynak tile değişince atlası eski olarak işaretleme ve yeniden build; elle değiştirilmemiş tile’ları taban dokudan tekrar türetme.
  - **Yaklaşım / sınır:** Gamelabs stale durumu; SpriteForge tek taban dokudan deterministik türetme ve düzenlenmemiş tile güncellemesi.
  - **Referans:** Gamelabs, SpriteForge.
- [ ] **EDIT-023 — Piksel çizim yardımcıları.** Pixel-perfect kalem, ayna, renk rampası ve grid overlay; noise ve piksel daire/ellipse yardımcıları.
  - **Yaklaşım / sınır:** Noise ve geometrik şekiller SpriteLab’ın ayrı ücretsiz araçlarıdır; tüm editörlerin bu işlevleri sunduğu varsayılmaz.
  - **Referans:** SpriteLab (araç kataloğu), Sprite AI (ayna kalem), SpriteForge (simetri).
- [ ] **EDIT-024 — Teknik sprite efektleri.** İç/dış kontur (outline), düşen/zemin gölgesi ve dithering.
  - **Referans:** SpriteLab, SpriteCook, Sprite AI.
- [ ] **EDIT-025 — SVG dönüşümü.** Raster piksel veya ikonları vektör biçimine dönüştürme.
  - **Referans:** SpriteLab, Layer, Scenario.
- [ ] **EDIT-026 — Chroma-key ve yarı saydam alpha işleme.** Otomatik key rengi, threshold, despill, kenar temizliği ve VFX color-to-alpha; korunmuş kaynaktan alpha cutoff.
  - **Yaklaşım / sınır:** Gamelabs radius/strength/opacity kontrolleri; SpriteCook sağlayıcı çağrısı olmadan cutoff.
  - **Referans:** Gamelabs, Sprite AI, SpriteCook.
- [ ] **EDIT-027 — Deterministik boyutlandırma ve tam sayı ölçek.** Piksel art için nearest-neighbor/tam sayı ölçek ve resize; yeni AI detayları eklemeden ölçüyü değiştirme.
  - **Referans:** SpriteLab, Sprixen, SpriteCook, Spritewright.
- [ ] **EDIT-028 — Görseldeki metni düzenleme ve yerelleştirme.** Görselde yazıyı silme, değiştirme veya başka dile çevirme.
  - **Referans:** Layer.
- [ ] **EDIT-029 — Collider ve hitbox tanımlama.** Oyun motoru için çarpışma alanlarını ve hitbox geometrisini tanımlama.
  - **Referans:** Ludo.ai Toolbox.
- [ ] **EDIT-030 — AI restorasyon ve denoise.** AI ile görüntü gürültüsünü azaltma, restorasyon ve renklendirme; maskeli nesne silme EDIT-002 kapsamındadır.
  - **Referans:** Layer.

## 4. Proje bağlamı ve Second Brain

- [ ] **CTX-001 — Proje / çalışma alanı.** Oyun başına kapsam, klasörler, ayrı asset koleksiyonları.
  - **Referans:** PixelLab, SpriteCook, Sprixen, SpriteForge, Ludo.ai, Scenario, Layer, Gamelabs, Aimagica, Codex Asset Forge, Spritewright, OhMyGame (beta).
  - **PRD notu:** Proje organizasyonu PRD’de kabul edilmiş; uygulama biçimleri seçime açık.
- [ ] **CTX-002 — Proje sanat yönü ve stil kilidi.** Oyun dünyası, sanat yönü ve yazılı stil kurallarını saklama; sonraki üretimlerde uygulanacak ortak kısıtlarla ilişkilendirme.
  - **Yaklaşım / sınır:** SpriteCook Theme; Sprixen style bible; Codex Asset Forge Style Studio. Palet kilidi CTX-019 kapsamında.
  - **Referans:** SpriteCook, Sprixen, SpriteForge, Layer, Aimagica, Codex Asset Forge.
- [ ] **CTX-003 — Tipli stil ve içerik referans setleri.** Tekrar kullanılan görseller, rol (stil/konu/poz/sahne), açıklama ve model uyumluluğu.
  - **Yaklaşım / sınır:** Layer tipli Reference Sets, temsilî ilk görsel, model uyumu ve set dışı override; SpriteForge style/subject ve klasörü referans seti yapma; Retro Diffusion My Styles eğitim gerektirmez. Palet mirası CTX-019.
  - **Referans:** SpriteLab, Retro Diffusion (web/API farkı), Layer, SpriteCook, Codex Asset Forge, SpriteForge, Scenario.
- [ ] **CTX-005 — Özel model eğitimi.** Stil/karakter/konu fine-tune, model sürümleri ve geri dönüş.
  - **Referans:** Scenario, Layer.
  - **PRD notu:** GPT Image/Codex App-server yolunda özel model eğitimi desteği kabul edilmiş değil.
- [ ] **CTX-007 — Kullanıcı üretim presetleri.** Kendi üretim ayarlarını kaydetme, yükleme ve yeniden kullanma.
  - **Referans:** SpriteCook, Retro Diffusion, Ludo.ai (.ludo.json).
- [ ] **CTX-008 — Tasarım dokümanı.** Oyun fikri, GDD, yazılı bağlam ve doküman sürümleri.
  - **Yaklaşım / sınır:** Ludo GDD ve doküman sürüm geçmişi; OhMyGame (beta) yerel Markdown/table; Codex Asset Forge tasarım belgesinden üretim.
  - **Referans:** Ludo.ai, Codex Asset Forge, OhMyGame (beta).
- [ ] **CTX-009 — Tasarım belgesinden asset görev listesi.** Brief veya tasarım dokümanından kalıcı asset ihtiyaç listesi oluşturma; stabil görev ID’si, dosya adı, ölçü, hedef, durum ve kabul kriterleri.
  - **Yaklaşım / sınır:** Codex Asset Forge tipli GenerationSpec ve manifest; çalıştırma planı ve ön onay JOB-018 kapsamındadır.
  - **Referans:** Codex Asset Forge, SpriteForge, OhMyGame (beta).
- [ ] **CTX-010 — Proje canvas’ı ve ilişkili çalışma dosyaları.** Doküman, referans, görsel, tablo ve işlerin ilişkili yerleşimi; açık disk modeli ve stabil ID bağlantıları.
  - **Yaklaşım / sınır:** OhMyGame (beta) açık disk board, Markdown, tablo, asset ve job kayıtları; harici disk revizyonu algılama. Layer ekip board. Scenario görsel workflow JOB-005 kapsamındadır.
  - **Referans:** OhMyGame (beta), Layer.
- [ ] **CTX-011 — Asset türü/konu merkezli kayıt.** Bir karakterin açı, hareket ve sheet'lerini aynı kayıt altında toplama.
  - **Yaklaşım / sınır:** Karakter → görünüm → hareket → kare → sheet; Gamelabs asset altında ortak üretim geçmişi.
  - **Referans:** Gamelabs, PixelLab, SpriteForge.
- [ ] **CTX-012 — Ajan talimatları ve proje hafızası.** Yeniden kullanılabilir üretim kuralları, kuruluş/proje kapsamı, override ve çalışırken öğrenilen bağlam.
  - **Yaklaşım / sınır:** Scenario kuruluş talimatı, proje override ve çalışırken öğrenilen hafıza ayrı; Layer proje/workspace skill kuralları. Dış ajan kurulum paketleri EXP-016.
  - **Referans:** Scenario, Layer Skills.
- [ ] **CTX-014 — Yorum ve iş birliği.** Paylaşılan board, asset yorumu, rol ve izin.
  - **Referans:** Layer, Scenario, Ludo.ai (Studio).
- [ ] **CTX-015 — Stil alternatifleri ve stil revizyonu.** Projeye uygulanacak farklı stil panolarını karşılaştırma, seçme ve revizyon ilişkisini saklama.
  - **Referans:** Sprixen, Codex Asset Forge.
- [ ] **CTX-019 — Kayıtlı paletler, palet kilidi ve miras.** Palet saklama/içe aktarma, renkleri zorlama veya rehberlik modu, proje paletini miras alma ve asset/iş düzeyi override.
  - **Yaklaşım / sınır:** SpriteCook Instructions/Force/Automatic ve .hex/.gpl/.pal; Gamelabs proje/asset/none; sağlayıcı önerisi ile kesin renk zorlaması ayrı.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprite AI, Retro Diffusion, Sprixen, Spritewright, Gamelabs, Layer.
- [ ] **CTX-020 — Hazır tema ve stil şablonları.** Hazır tema, sanat stili ve örnek şablonlarıyla çalışmaya başlama.
  - **Yaklaşım / sınır:** Teknik render modu ve sanat türü GEN-020 kapsamındadır.
  - **Referans:** Aimagica, Codex Asset Forge (12 UI stili), Sprite AI, SpriteCook, Retro Diffusion.

## 5. Asset kütüphanesi ve dosya yönetimi

- [ ] **LIB-001 — Kütüphane ve galeri.** Üretilen/içe alınan assetleri tek yerde gösterme.
  - **Referans:** PixelLab, SpriteCook, Sprixen, Retro Diffusion, Scenario, Layer, Gamelabs, OhMyGame (beta).
- [ ] **LIB-002 — Arama/etiket/filtre.** Model, tür, tarih, prompt, proje ve koleksiyona göre arama/filtre/etiket; favori, pin ve asset notları.
  - **Referans:** PixelLab, Retro Diffusion, Scenario, Layer, Ludo.ai, Spritewright.
- [ ] **LIB-003 — Yeniden kullanılabilir asset.** Aynı kaydı birden fazla projeye/oturuma bağlama.
  - **Yaklaşım / sınır:** Layer aynı tek kayıt birden çok projeye bağlı; dosya kopyalama ile aynı varlığı referanslamayı ayır.
  - **Referans:** Layer, Scenario (koleksiyon), SpriteForge (klasör üyeliği).
- [ ] **LIB-004 — Üretim metadata’sı ve soy ağacı.** Prompt, model, ayarlar, kullanılan kaynak/referans, parent asset, job ve sürüm kimliği, uygulanan palet, checksum.
  - **Referans:** Spritewright, Codex Asset Forge, Layer, Scenario, SpriteCook, Sprixen, OhMyGame (beta).
- [ ] **LIB-005 — Üretim geçmişi ve ayarları yeniden kullanma.** Önceki üretim ayarını yükleme veya bilinçli yeni üretim başlatma; sürüm geri alma LIB-006 kapsamındadır.
  - **Referans:** PixelLab, SpriteCook, Retro Diffusion, Ludo.ai, Gamelabs.
- [ ] **LIB-006 — Sürüm geçmişi.** Eski çıktıyı koruma, geri dönüş.
  - **Yaklaşım / sınır:** Spritewright yeni PNG sürümü; doküman ve model sürümleri sırasıyla CTX-008 ve CTX-005.
  - **Referans:** Sprixen, SpriteForge, Spritewright, Ludo.ai (tileset eski seti korunur).
- [ ] **LIB-007 — Yerel dosya sahipliği ve sonuçları diske alma.** Gerçek proje klasörü, sidecar manifest, yerel workspace; geçici URL yerine kalıcı yerel dosya.
  - **Yaklaşım / sınır:** Codex Asset Forge sidecar, Spritewright `games/<game>/assets/`, OhMyGame (beta) proje-relative dosyalar ve klasör yapısını koruma.
  - **Referans:** Codex Asset Forge, Spritewright, OhMyGame (beta), Ludo.ai CLI, Gamelabs.
  - **PRD notu:** Local-first dosya sahipliği PRD’de kabul edilmiş.
- [ ] **LIB-008 — Çöp kutusu.** Silinen çalışma/asset geri yükleme.
  - **Referans:** Spritewright.
- [ ] **LIB-010 — Kaynak–aday–onaylı asset yaşam döngüsü.** Ham kaynak ve üretim adaylarını ayrı tutma; adayları karşılaştırma, shortlist, tekli/toplu kabul ve kabul edilmiş asset kaydı.
  - **Yaklaşım / sınır:** Spritewright source/candidate/approved; Aimagica shortlist; Codex Asset Forge tekli/toplu kabul ve ardından katalog güncellemesi.
  - **Referans:** Spritewright, Codex Asset Forge, Aimagica.
- [ ] **LIB-012 — Teslim ve yayımlanma durumu.** Kabul edilmiş asset’in motora/ekibe teslim edilip edilmediğini ayrı durum olarak işaretleme.
  - **Yaklaşım / sınır:** Layer format dönüştüren ihracatta Published varsayılan işaretli; normal indirme durumu değiştirmez. LIB-010 içerik kabulüdür; teslim takibi ayrı kullanıcı ihtiyacıdır.
  - **Referans:** Layer.
- [ ] **LIB-013 — Yerel saklama ve temizlik politikası.** Yerel orijinal, türev ve geçici dosyaların saklama süresi, temizleme ve kullanıcı denetiminde kalıcı kopya.
  - **Yaklaşım / sınır:** SpriteCook 14 Aralık duyurusu: Free 10 asset dolunca yeni üretim engeli, eski dosyalar otomatik silinmez. Ludo API geçici 7 gün/Keep; Scenario Free 30 gün; Kitforge2D 1 yıl hareketsizlik. Yerel orijinal/türev saklama ayrı.
  - **Referans:** SpriteCook (14 Aralık duyurusu), Ludo.ai, PixelLab, Kitforge2D, Scenario.
  - **PRD notu:** Local-first uygulamada rakiplerin bulut plan kotaları doğrudan ürün gereksinimi değildir.
- [ ] **LIB-014 — Dosya ve klasör içe aktarma.** Var olan oyun/art klasörünü bağlama veya dosya ağacını koruyarak içe alma.
  - **Referans:** Spritewright, OhMyGame (beta), Codex Asset Forge.
- [ ] **LIB-015 — Hazır asset kaynak kütüphanesi.** Ücretsiz veya lisanslı hazır oyun assetlerini arayıp projeye içe alma.
  - **Referans:** Codex Asset Forge Resource Center (Kenney, Game-icons), Sprixen (CC0 3D model kütüphanesi).
- [ ] **LIB-016 — Topluluk galerisi, paylaşım ve remix.** Asset veya stil için public/private görünürlük; topluluk örneklerinden referans/remix ve paylaşım.
  - **Yaklaşım / sınır:** Başka kullanıcı çıktılarının ticari lisansı ve kullanıcı üretimi görünürlüğü ayrıdır.
  - **Referans:** Retro Diffusion, SpriteCook, Sprite AI, Aimagica, Kitforge2D.

## 6. Üretim işleri ve otomasyon

- [ ] **JOB-001 — Asenkron iş kuyruğu ve durum bildirimi.** Kuyruk, paralellik, bekleme, ilerleme, başarı/hata ve kısmi sonuç; polling/long-poll veya webhook ile sonuç bildirimi.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen (webhook), Retro Diffusion, SpriteForge, Codex Asset Forge, Spritewright, Ludo.ai, Gamelabs, OhMyGame (beta).
- [ ] **JOB-002 — İptal, retry ve log.** Hata takibi, yeniden deneme, iptal istendi/iptal gerçekleşti ayrımı.
  - **Referans:** Codex Asset Forge, Spritewright, Sprite AI, SpriteCook, SpriteForge, Layer.
- [ ] **JOB-003 — Idempotency / iş tekrar kullanımı.** Aynı isteğin tekrarında gereksiz üretimi önleme veya önceki çıktıyı döndürme.
  - **Yaklaşım / sınır:** Sprite AI 24 saat aynı gövdede önceki sonuç; OhMyGame (beta) ajan aynı çözülmüş ayarı tekrar kullanabilir, UI Generate yeni iş açar.
  - **Referans:** Retro Diffusion, Sprite AI, Sprixen, SpriteForge (isteğe bağlı request ID); OhMyGame (beta; ajan koşu tekrar kullanımı).
- [ ] **JOB-004 — Tekrarlanabilir üretim reçeteleri.** Girdileri ve adımları kaydedip tekrar çalıştırma; görsel grafiği seçmeden de üretim reçetesi kullanma.
  - **Referans:** Ludo.ai CLI (ludo-assets.json ile yeniden üretim), Codex Asset Forge, Scenario, Layer.
- [ ] **JOB-005 — Görsel workflow editörü.** Düğüm tabanlı üretim ve düzenleme zincirleri, paylaşma ve JSON ile taşıma.
  - **Yaklaşım / sınır:** Batch/loop JOB-012, sade form JOB-006.
  - **Referans:** Scenario, Layer.
- [ ] **JOB-006 — Göreve özel form / wizard.** Karmaşıklığı gizleyen adım adım veya tek iş ekranı.
  - **Yaklaşım / sınır:** Gamelabs Wizard/Freeform ortak geçmiş; Scenario workflow giriş/çıkışını sade form olarak sunar; Kitforge2D tür ekranları tanıtım.
  - **Referans:** Gamelabs, Scenario Apps, Codex Asset Forge, Kitforge2D.
- [ ] **JOB-008 — Sağlayıcı tespiti.** Mevcut AI hesabı, API veya local model bağlantısını tanılama.
  - **Yaklaşım / sınır:** Spritewright bağlantı/sağlık tanılama; OhMyGame (beta) ilk kurulumda sağlayıcı bağlantısını ayrı yapılandırır.
  - **Referans:** Spritewright, OhMyGame (beta).
- [ ] **JOB-009 — Üretim öncesi maliyet ve bütçe yönetimi.** Model/iş bazlı tahmini maliyet, rezervasyon, bütçe ve kullanım tavanı.
  - **Yaklaşım / sınır:** Layer tahmini maliyeti ayırıp teslimde tahsil eder; SpriteForge/Sprixen tavanı, Scenario workflow tahmini, Spritewright günlük sınır. Üretim fiyatı sağlayıcıya göre değişir.
  - **Referans:** Sprite AI, Retro Diffusion, Scenario, Spritewright, Layer, SpriteForge, Sprixen, PixelLab (capabilities), SpriteCook (katalog).
  - **PRD notu:** GameArtCraft kendi kredi sistemi sunmayacak; yalnız sağlayıcıdan alınabilen kota/maliyet anlamlı olabilir.
- [ ] **JOB-010 — İş bağımlılıkları.** Üretim tamamlanmadan bağlı işi sıraya alma veya hazır kaynak gelene kadar bekletme.
  - **Yaklaşım / sınır:** PixelLab karakter ID’si tamamlanmadan animasyon bağlar; OhMyGame (beta) bağımlılık hazır değilse sağlayıcı işi başlamaz.
  - **Referans:** PixelLab, OhMyGame (beta); SpriteCook run nesnesi.
- [ ] **JOB-011 — Workflow içinde ara adım onayı.** Çok aşamalı akışı ara kalite/karar noktasında durdurup kullanıcı onayı ile devam ettirme.
  - **Yaklaşım / sınır:** Çalıştırma öncesi plan/maliyet onayı JOB-018 kapsamındadır.
  - **Referans:** Scenario.
- [ ] **JOB-012 — Batch/loop ve koşullu akış.** Liste başına alt akış, alt küme, paralel üretim ve mantık.
  - **Referans:** Scenario, Layer (workflow).
- [ ] **JOB-013 — Sağlayıcı kısmi tüketim takibi.** Kısmi başarı ve başarısızlıkta sağlayıcının gerçekleşen tüketim, iade veya serbest bırakılan rezervini göstermek.
  - **Yaklaşım / sınır:** SpriteForge kısmi set/animasyon sonuçlarını ayrı muhasebeleştirir, kullanılamayan eksik terrain setini iade eder; Layer tamamlanmış workflow adımlarını ücretlendirir. İş sonucu JOB-001 kapsamındadır.
  - **Referans:** SpriteForge, Layer, SpriteLab (başarısız varyant iadesi).
  - **PRD notu:** Uygulamanın kendi kredi sistemi yok; kısmi sonuç ve sağlayıcı durumunu izlemek ayrı değerlendirilir.
- [ ] **JOB-015 — Arayüze göre yetenek ve izin görünürlüğü.** Seçilen web, REST, MCP, CLI veya eklenti yüzeyinde kullanılabilir üretim/kütüphane işlemlerini ve gerekli izinleri kullanıcıya göstermek.
  - **Yaklaşım / sınır:** SpriteForge REST ile OAuth MCP kapsamı farklı; SpriteCook REST’te UI/preset kapsamı farklı; Retro Diffusion My Styles web 4, API 1. Ürünlerde farklı yetenekler belgelenmiş; birleşik kullanıcı görünümü GameArtCraft için çıkarımdır.
  - **Referans:** SpriteForge, Retro Diffusion, SpriteCook, OhMyGame (beta), Ludo.ai.
- [ ] **JOB-016 — Ajan ve medya sağlayıcı ayrımı.** Metin/planlama ajanını görüntü, video ve diğer üretim sağlayıcılarından bağımsız seçme.
  - **Referans:** OhMyGame (beta), Spritewright.
  - **PRD notu:** Alternatif medya sağlayıcısı kabul edilmiş kapsam değil; PRD görüntü üretiminde GPT Image öngörüyor.
- [ ] **JOB-018 — Üretim öncesi plan ve maliyet onayı.** Ajanın iş planı, model, miktar ve varsa sağlayıcı maliyetini gösterip kullanıcı onayı sonrasında çalıştırması.
  - **Referans:** Layer, Sprite AI Agent, SpriteForge, Retro Diffusion Generation Assistant.
- [ ] **JOB-019 — Uygulama içi AI sohbet asistanı.** Sohbetten asset üretme ve düzenleme araçlarını çalıştırma, sonuçlarla devam etme.
  - **Referans:** Layer, Sprixen Sprix AI, Retro Diffusion Generation Assistant, Ludo.ai asistan, SpriteCook agent, OhMyGame (beta).
- [ ] **JOB-020 — Üretim sağlayıcısı eklentileri.** Ek medya sağlayıcısı veya yerel ComfyUI gibi üretim altyapılarını eklenti üzerinden bağlama.
  - **Yaklaşım / sınır:** Harici yaratıcı editör bağlantısı EXP-008.
  - **Referans:** OhMyGame (beta).
  - **PRD notu:** Alternatif medya sağlayıcısı kabul edilmiş kapsam değil; PRD görüntü üretiminde GPT Image öngörüyor.
- [ ] **EXP-009 — Mevcut AI hesabı.** Kullanıcının mevcut yerel Codex oturumu veya başka sağlayıcı hesabıyla bağlantı kurma.
  - **Yaklaşım / sınır:** Bağlantı kurulumu bu madde; bağlantı sağlık testi JOB-008, ajan/medya ayrımı JOB-016. Yerel Codex oturumu teknik örnektir, izin veya GPT Image yetenek garantisi değildir.
  - **Referans:** Codex Asset Forge, Spritewright, OhMyGame (beta).
  - **PRD notu:** Kendi ChatGPT hesabı ve yerel Codex App-server teknik olarak doğrulandı. Yerel MVP geliştirmesi 05.12.2026’da onaylandı. Dağıtım kapalı, çünkü dağıtılacak ürünün abonelikle kullanım izni doğrulanmadı. [Kullanım izni](ai-access-validation.md#kullanım-izni)

## 7. Dışa aktarım ve entegrasyonlar

- [ ] **EXP-001 — PNG / şeffaf PNG.** Tek asset veya kare.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Sprite AI, Gamelabs, Aimagica.
- [ ] **EXP-002 — GIF / WebP / video.** Hareket önizleme, klip ve animasyon.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Retro Diffusion, Spritewright, Gamelabs.
- [ ] **EXP-003 — Sprite atlas + JSON.** Hücre/kare bilgisi, pivot, süre, hareket adı; gerçek paketleme ve metadata ayrımı.
  - **Yaklaşım / sınır:** Codex Asset Forge sabit 2048/padding/ID listesi yazan atlas arayüzü gerçek paketlenmiş PNG/koordinat üretimiyle eşdeğer değil.
  - **Referans:** PixelLab, Sprite AI, Sprixen, Ludo.ai, Spritewright, Kitforge2D (belgelenen çıktı); Codex Asset Forge (atlas arayüzü; gerçek paketleme doğrulanmadı).
- [ ] **EXP-004 — Aseprite dosya içe/dışa aktarımı.** Düzenlenebilir .aseprite kareleri ve etiketleri içe/dışa aktarma.
  - **Yaklaşım / sınır:** Aseprite eklenti/skill entegrasyonu EXP-008; Sprite AI Aseprite aktarımı eklenti üzerinden, SpriteLab eklentisi henüz yayımlanmadı.
  - **Referans:** PixelLab, SpriteLab (dosya), SpriteCook, SpriteForge.
- [ ] **EXP-005 — Motor hedefli dışa aktarım.** Oyun motoruna uygun dosya ve metadata; Godot, Unity, Tiled, GameMaker, Phaser ve RPG Maker formatları/paketleri veya diğer motora özel teslim.
  - **Yaklaşım / sınır:** Motor hedefleri bağımsız seçilebilir: Godot / Unity / Tiled / GameMaker / Phaser / RPG Maker. Unreal ve Construct için uyumlu dosya/rehber, Roblox için SpriteCook demo; native paketle karıştırılmamalı. Motor eklentisi EXP-015.
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Ludo.ai, Layer, SpriteForge; Gamelabs (harita JSON eşleme gerekli).
- [ ] **EXP-006 — Motor ve ajan için semantik asset manifesti.** Onaylı dosyanın ID, runtime yol, kullanım amacı ve teknik bilgilerini dış sistemlere aktaracak manifest; dahili soy ağacı LIB-004 kapsamındadır.
  - **Yaklaşım / sınır:** Codex Asset Forge .asset.json ve merkezi assets.json: runtime path, boyut, format, state/content zone, kaynak iş ve kabul zamanı.
  - **Referans:** Codex Asset Forge, Ludo.ai (ludo-assets.json), Aimagica, Sprixen, OhMyGame (beta).
- [ ] **EXP-007 — MCP / REST / SDK / CLI.** Dış ajan ve üretim araçlarına erişim (ürüne göre değişir).
  - **Referans:** PixelLab, SpriteLab, SpriteCook, Sprixen, Retro Diffusion, Sprite AI, SpriteForge, Ludo.ai (API/MCP beta), Scenario, Layer, Gamelabs.
- [ ] **EXP-008 — Harici yaratıcı editör entegrasyonu.** Aseprite, Tiled, Blender veya Photoshop gibi harici editörlere eklenti/skill ile bağlanma ve dosya aktarımı.
  - **Yaklaşım / sınır:** SpriteLab Aseprite eklentisi henüz yayımlanmadı. Sağlayıcı eklentisi JOB-020, motor eklentileri EXP-015.
  - **Referans:** OhMyGame (beta, yerel editör gerektirir), Layer, PixelLab, Retro Diffusion (yerel Aseprite eklentisi), Sprite AI, Scenario.
- [ ] **EXP-010 — Katmanlı teslim.** Birleşik PSD veya ayrı katmanlar, toplu isimlendirme.
  - **Yaklaşım / sınır:** Layer PSD, birleştirilen çoklu görsel ve Explode Layers; Kitforge2D PNG katman ZIP’i.
  - **Referans:** Layer (PSD); Scenario (katman ayırma; PSD formatı doğrulanmadı); Kitforge2D (PNG katman ZIP’i).
- [ ] **EXP-011 — Lottie çıktısı.** Videodan raster kare tabanlı Lottie animasyonu oluşturma.
  - **Yaklaşım / sınır:** Niş çıktı formatı; EXP-002 hareketli önizleme/video dosyalarından bağımsız seçilebilir.
  - **Referans:** Layer.
- [ ] **EXP-013 — Dosya adlandırma şablonları.** Dışa aktarımda proje, ad ve sıra numarasından otomatik isim; hedef klasör ve runtime yolu.
  - **Referans:** Layer, Codex Asset Forge.
- [ ] **EXP-015 — Oyun motoru eklentisi.** Motor içinden asset üretme veya proje kaynaklarına aktarma ve motor bağlantısı.
  - **Referans:** Ludo.ai Unity, Scenario Unity/Godot, Sprixen Godot, OhMyGame (beta motor eklentileri).
- [ ] **EXP-016 — Dış ajanlar için skill ve eklenti paketleri.** Hazır SKILL.md, AGENTS.md, Claude Code/Codex entegrasyon paketleriyle dış ajanın üretim araçlarını kullanması.
  - **Yaklaşım / sınır:** Proje içi hafıza/talimat CTX-012, protokol erişimi EXP-007.
  - **Referans:** SpriteCook, Sprixen, SpriteForge, Retro Diffusion.
- [ ] **EXP-017 — PNG kare dizisi.** Animasyonun numaralı PNG karelerini tek tek veya ZIP olarak dışa aktarma.
  - **Referans:** Layer, Sprite AI, SpriteForge, Sprixen, Ludo.ai, SpriteCook.
- [ ] **LIB-009 — Toplu taşıma/dışa aktarma.** Klasör ve dosyaları paket halinde teslim etme.
  - **Referans:** Retro Diffusion, Codex Asset Forge, Aimagica, Layer (toplu ZIP).

## 8. Komşu kapsam

Bu özellikler mevcut 2D vizyonunun dışında veya komşu alanlardır. Seçim yapılabilir fakat otomatik kapsam genişletme anlamına gelmez.

- [ ] **ADJ-001 — 3D model ve texture üretimi.** 3D mesh, PBR, retexture, remesh ve rig.
  - **Referans:** Sprixen, Ludo.ai, Scenario, Layer, OhMyGame (beta), Retro Diffusion.
- [ ] **ADJ-002 — 3D’den 2D sprite çıkarma.** Rig ve kamera yönlerinden 2D sprite sheet render.
  - **Referans:** Ludo.ai, Sprixen.
- [ ] **ADJ-003 — Ses efekti ve ortam sesi.** Prompt ile ses, ambience ve efekt üretme.
  - **Referans:** PixelLab, Sprixen, Ludo.ai, Scenario, Layer, OhMyGame (beta), Kitforge2D (tanıtım).
- [ ] **ADJ-004 — Müzik ve döngü.** Fon müziği ve loop üretme.
  - **Referans:** PixelLab, Sprixen, Ludo.ai, Scenario, Layer, OhMyGame (beta), Kitforge2D (tanıtım).
- [ ] **ADJ-005 — Seslendirme.** Metinden konuşma ve karakter sesi.
  - **Referans:** Ludo.ai, Scenario, Layer, OhMyGame (beta), Kitforge2D (tanıtım).
- [ ] **ADJ-006 — Oyun geliştirme ajanı.** Assetleri oyuna yerleştiren, kodlayan ve test eden ajan.
  - **Referans:** PixelLab, Sprixen, SpriteForge, OhMyGame (beta).
- [ ] **ADJ-007 — Oyun yayınlama ve canlı servisler.** Yayın, kayıt, lobi, leaderboard ve analiz.
  - **Referans:** PixelLab, Sprixen, OhMyGame (beta).
- [ ] **ADJ-008 — Trailer ve playable reklam.** Video/pazarlama görseli, reklam prototipi.
  - **Referans:** Layer, Scenario, Ludo.ai.
- [ ] **ADJ-009 — Skybox ve panorama.** Oyun sahnesi için 360° panorama, HDR/EXR veya cubemap üretimi ve dışa aktarımı.
  - **Referans:** Scenario, Layer.
- [ ] **ADJ-010 — Oyun fikirleri ve eğitim içerikleri.** Oyun fikirleri, araştırma ve motor eğitim içeriği üretimi.
  - **Referans:** Ludo.ai.

---

## Referanslar ve kanıt sınırları

Ürün başına ayrıntılı birincil kaynak, fiyat, kota, lisans ve sürüm bilgisi araştırma arşivindedir. Buradaki seçimler için başka bir rakip analizi dosyası açmaya gerek yoktur.

| Ürün | Araştırma bölümü | Önemli sınır |
| --- | --- | --- |
| PixelLab | [PixelLab](research.md#1-pixellab) | Skeleton v3/PixMiniMax beta; custom gövde şablon klip kullandırmaz; ücretsiz MCP ve kota çelişkileri |
| SpriteLab | [SpriteLab](research.md#2-spritelab) | Wardrobe Dragonlord erken erişim; UI Kit erken erişim; Aseprite eklentisi henüz yayımlanmadı; exact-size istisnası |
| SpriteCook | [SpriteCook](research.md#3-spritecook) | REST ile web/MCP aynı kapsama sahip değil; iptal iadesi belirsiz; 14 Aralık saklama değişikliği henüz yürürlükte değil |
| Sprixen | [Sprixen](research.md#4-sprixen) | Gelişmiş timeline/onion skin ve özel stil eğitimi yol haritasında; premium kare sayısı ve süre çelişkileri |
| Retro Diffusion | [Retro Diffusion](research.md#5-retro-diffusion) | Web'de dört, API'de bir stil referansı; negative prompt işlenmiyor; API plan kotası ile kamusal aboneliksiz fiyat sayfası çelişkili |
| Sprite AI | [Sprite AI](research.md#6-sprite-ai-sprite-aiart) | Ücretsiz/tek seferlik kredi ticari lisansları ve Agent/MCP ayrıntıları kesin değil |
| SpriteForge | [SpriteForge](research.md#7-spriteforge-spriteforgetech) | Canlı editör ve işlem bazında sağlayıcı dağılımı doğrulanmadı |
| Ludo.ai | [Ludo.ai](research.md#8-ludoai) | 3D rotası her 2D stil için uygun olmayabilir; API/MCP ücretli hesap; model geçişleri ve ihracat koşulları tarihli |
| Scenario | [Scenario](research.md#9-scenario) | Bulut model eğitimi ve iş altyapısı; ücretsiz saklama sınırı; gerçek üretim başarısı ölçülmedi |
| Layer AI | [Layer AI](research.md#10-layer-ai) | Ajanla yapılan rig vb. native editörle eşdeğer değil; güncel/eski kredi kuralları çelişkili |
| Kitforge2D | [Kitforge2D](research.md#11-kitforge2d) | Tanıtımdaki deneyim canlı üretimle doğrulanmadı; fiyat kartı ve gerçek JSON şeması eksik; bulut hizmeti |
| Codex Asset Forge | [Codex Asset Forge](research.md#12-codex-asset-forge-ui-forge) | Üretim kategorileri UI ağırlıklı; atlas kodu gerçek paketlenmiş PNG/koordinat üretimini göstermiyor; 9-slice sınır JSON'u motor testi değil |
| Spritewright | [Spritewright](research.md#13-spritewright) | Tam katmanlı editör değil; otomatik animasyon tutarlılığı ve sağlayıcı oturumları canlı test edilmedi |
| Gamelabs Studio | [Gamelabs Studio](research.md#14-gamelabs-studio) | Sheet tek raster doküman, bağımsız kare timeline değil; motor harita JSON eşlemesi kullanıcıya ait; yerel değil |
| Aimagica | [Aimagica](research.md#15-aimagica) | Kategoriler ortak Create formuna yönelen presetler; motor özel paketi yok; çalışma alanı hesap arkasında; Hobby lisansı belirsiz |
| OhMyGame | [OhMyGame](research.md#16-ohmygame) | Pixel preset prompt kısıtı, kesin grid garantisi değil; Aseprite skill yerel harici uygulama gerektirir; geniş oyun yapımı kapsamı |

### İş modeli ve kullanım koşulları

Bunlar özellik seçimi değil, referans bağlamıdır. Başlangıç fiyatları ve birimler karşılaştırılabilir değildir.

| Yaklaşım | Referanslar | Ürün açısından fark |
| --- | --- | --- |
| Abonelik ve üretim kotası | PixelLab $12/$24/$50; SpriteLab $7,99–$59,99; SpriteCook $12/$30/$100; Sprixen $10; Sprite AI $8/$24/$50 | Hazır modeller ve hizmet altyapısı, fakat hesap bakiyesi ve arayüze göre erişim sınırları; SpriteLab API ek yükü plana göre değişiyor |
| Kullanım başına ön ödemeli bakiye | Retro Diffusion (görsel $0,03'ten), SpriteForge (çözünürlük/model başına değişen USD bedeli) | Sabit aylık zorunluluk olmadan üretim; Retro Diffusion API plan kotası konusu açık |
| Abonelik + ek kullanım / çalışma alanı bütçesi | Ludo.ai, Scenario, Layer AI | Otomasyon ve ekip bütçesi; Ludo API/MCP yalnız uygun planlarda, Layer koltuk başına ücret almıyor |
| Türe göre krediyle sade üretim | Gamelabs Studio $10/$20/$50; Aimagica $2,99/$4,99/$7,99; Kitforge2D (fiyatı bulunamadı) | Gamelabs bütün planlarda API/MCP ve süresiz kredi beyan ediyor; Aimagica Hobby ticari hakkı belirsiz; Kitforge2D aylık kredi ve yenileme koşullarında çelişki var |
| Kullanıcının mevcut sağlayıcısı | Codex Asset Forge, Spritewright, OhMyGame | Uygulamaya ait ayrı üretim kredi sistemi yerine sağlayıcı erişimi; gerçek üretim maliyeti ve yetenekleri sağlayıcıya bağlı |

**Açık sorular:** Dış AI sağlayıcısına gönderilen girdinin saklanması, Codex/GPT Image erişim izinleri, ücretsiz/ücretli lisanslar, gerçek çıktı kalitesi ve motor entegrasyonu ayrıca doğrulanmalıdır. Kitforge2D fiyat kartı/JSON ve Aimagica özel çalışma alanı erişim sınırları araştırmada ayrıntılı tutulur.

**Toplam:** 147 seçilebilir özellik (komşu kapsam dahil).

## Eski özellik kimlikleri

Birleştirme sırasında kaldırılan kimliklerin karşılıkları aşağıdadır. ANI-008 (kare seçimi/sıralama), EDIT-011 (sheet dilimleme; önceki birleşik sheet kesme/paketlemenin dilimleme kısmı), JOB-005 (görsel workflow editörü) eski anlamlarıyla yeniden açıldı. EDIT-011’in önceki paketleme kısmı ANI-012’de kalır. Kategori değiştiren kimlikler aynı kaldı.

| Eski ID | Geçerli ID |
| --- | --- |
| ANI-013 | ANI-017 |
| ANI-015 | ANI-006 |
| ANI-016 | ANI-009 (kare verisi), ANI-011 (anchor), ANI-010 (oynatma) |
| EDIT-003 | EDIT-002 |
| EDIT-022 | EDIT-007 |
| CTX-004 | CTX-002 |
| CTX-006 | CTX-003 |
| CTX-013 | LIB-010 |
| CTX-016 | CTX-003, CTX-019 |
| CTX-017 | CTX-012 |
| CTX-018 | CTX-010 |
| LIB-011 | EDIT-016 |
| JOB-007 | CTX-009 |
| JOB-014 | JOB-001 |
| JOB-017 | LIB-007 |
| EXP-012 | EDIT-017 |
| EXP-014 | EDIT-016 |

