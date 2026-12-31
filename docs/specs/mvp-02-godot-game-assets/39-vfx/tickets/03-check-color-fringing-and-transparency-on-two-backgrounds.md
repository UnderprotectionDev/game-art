# 03 — Check Color Fringing and Transparency on Two Backgrounds

**What to build:** Aynı kare iki farklı oyun arka planında görünür; chroma bulaşması yerel olarak azaltılırken halkanın kendi renginin ve dereceli saydamlığının korunması sınanır.

**Blocked by:**

- [39.02 Reuse VFX Components](02-reuse-vfx-components.md) — saklanmış parçalardan hazırlanan efekt.
- [24.01 Sprite Sheet Creation](../../24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.

**Status:** implemented — verified locally on compiled macOS Electron with fake Codex; packaged run and a real AI sheet open (31 Dec 2026)

**Teknik referans** [14.02 Adjust the Alpha Threshold from the Preserved Source](../../../mvp-01-single-image-production/14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) — eşik öncesi kaynaktan düzeltilmiş saydamlık.

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] Aynı sheet kar ve mağara zemininde renk saçağı olmadan, halkanın içinden zemin seçilerek oynar.
- [x] Kaydedilmiş parçalardan büyü efekti oluşturulur; chroma rengine yakın dış halka iki arka planda kontrol edilip kenar rengi temizlenir. Tek şeffaf sheet kar ve mağarada halkanın rengini ve kademeli saydamlığı korur.
- [x] Yarı saydam glow/ring’de kısmi alfa aralığı ve iki farklı zeminde matte renk kalıntısı doğrulanır; temizleme glow’u silmez.

**Kabul kanıtı (31 Aralık 2026).** `vfx.verify.ts` lekeli sheet’te pembe kenarı iki zeminde gösterdi, **Edge colour** ile temizledi ve kopyayı kaydetti. Diskteki kopya çizimdeki 14 kısmi alfa düzeyinin tamamını en çok bir basamak farkla taşır, silinen piksel sayısı 0’dır. Zeminle aynı tonda yeşil halka `crates/core/tests/vfx_edit.rs` ve `vfx_generation.rs` içinde sınanır. Aynı dosyadaki `--ignored` test paketlenmiş sheet’i gerçek Godot 4.8’de kar ve mağara üzerinde oynattı. Alfası 20 ve üzerindeki piksellerde fark kanal başına en çok 1, kare süresi 79–83 ms oldu. Alfası daha düşük pikselleri Godot’nun Fix Alpha Border ayarı en çok 11 basamak değiştirdi. Lekeli ve düz sheet’ler deney dosyasıdır. Gerçek Codex’in tek sheet’i şeffaf geldi, renkli kenarı 0 pikseldi. Renkli kenar bırakan gerçek bir sheet bu yüzden denenmedi.

Derlenmiş Electron koşusu ayrıca RGB’sine magenta matte karışmış şeffaf bir PNG’yi temizledi. Kaydedilen karelerde altı kısmi alfa düzeyi aynen kaldı ve görünen pikseller efektin kendi rengine döndü. Bu koşuda sahte Codex kullanıldı. [VFX koşusu](../../../../../.claude/skills/verify-gameartcraft/journeys/vfx.verify.ts)

[Phase Specification](../spec.md)
