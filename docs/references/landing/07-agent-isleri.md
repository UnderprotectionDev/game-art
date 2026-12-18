# Paralel agent işleri ve akış

Paralel iş şeritleri, hub, board ve durum göstergeleri. En iyi 30 seçim. Ücret: Ücretsiz / Ücretli / ? (bilinmiyor); her bölümde ücretsizler önce gelir.

| # | Bileşen | Kütüphane | Ücret | Ne yapıyor | GameArtCraft'ta nerede |
|---|---|---|---|---|---|
| 1 | [Sub-agent Fanout](https://interfaces.show/sub-agent-fanout/) | Interfaces.show | Ücretsiz | Görev düğümü 4 uzman agent'a dağılır, Working → done, sonra birleşir | Ana akış: üret/recolour/temizle/dışa aktar şeritleri |
| 2 | [Multi-Agent Board](https://interfaces.show/multi-agent-board/) | Interfaces.show | Ücretsiz | 6 agent kartı canlı ilerleme çubuklarıyla, Pause düğmesi | Paralel işler panelinin kart şeridi |
| 3 | [Agent Run](https://interfaces.show/agent-run/) | Interfaces.show | Ücretsiz | Prompt, araçlar, yanıt düğümleri; kenarlarda noktalı darbeler gezer | Akış şeması: piksel düğümlerle prompt'tan sonuca |
| 4 | [Background Dock](https://interfaces.show/background-dock/) | Interfaces.show | Ücretsiz | Başlatılan görevler dock yuvalarına küçülüp arka planda çalışır | "İşler arka planda sürer" dock'u |
| 5 | [GPU Cluster](https://interfaces.show/gpu-cluster/) | Interfaces.show | Ücretsiz | İş gönderildikçe 8 GPU karosu yanar | Piksel karolarla iş yuvaları |
| 6 | [Task Board Agent](https://interfaces.show/task-board-agent/) | Interfaces.show | Ücretsiz | Agent görevleri kanban kartları olarak akar | Panel: iş kartları sütunlar arasında |
| 7 | [AI Agent Lanes](https://kokonutui.com/docs/ai/ai-agent-lanes) | KokonutUI | Ücretsiz | Taralı/dithered çubuklu Gantt, tarama imleci | Paralel şeritler paneli, dither çubuklar |
| 8 | [Status Island](https://kokonutui.com/docs/navigation/status-island) | KokonutUI | Ücretsiz | "N iş çalışıyor" dock pili, hover'da açılır | Üst çubukta çalışan iş sayacı |
| 9 | [AI Test Results](https://kokonutui.com/docs/ai/ai-test-results) | KokonutUI | Ücretsiz | Her test için tik dolar, süit sayaçları artar | İş ilerlemesi piksel tikleriyle |
| 10 | [agent-relay](https://reactbits.dev/micro/agent-relay) | ReactBits | Ücretsiz | Router düğümü uzman agent'lara iş yollar, yolda darbe gezer | Router'dan piksel agent'lara iş yönlendirme |
| 11 | [lattice-loader](https://reactbits.dev/micro/lattice-loader) | ReactBits | Ücretsiz | Yanan hücre dalgası düşünme göstergesi (status-mark, call-chip, agent-gate aynı sayfada) | Agent düşünme göstergesi ve izin istemi |
| 12 | [faulty-terminal](https://reactbits.dev/backgrounds/faulty-terminal) | ReactBits | Ücretsiz | Titreyen CRT glif alanı (letter-glitch aynı sayfada) | Canlı iş günlüğü dokusu, mono |
| 13 | [workflow-board](https://paceui.com/components/agents/workflow-board) | PaceUI | Ücretsiz | Kanban Queued/Running/Done, araç hapları, Approve/Decline | İş şeritleri panosu: poz, recolour, temizlik |
| 14 | [multi-step-loader](https://ui.aceternity.com/components/multi-step-loader) | Aceternity | Ücretsiz | Modalda onay işaretli adım listesi (kuyrukta/çalışıyor/bitti) | Üretim adımlarının durum listesi |
| 15 | [n8n-workflow-block](https://ui.tripled.work/components/n8n-workflow-block) | UI TripleD | Ücretsiz | Kesik çizgili bağlayıcılı Trigger/Action düğümleri | Prompt→üret→seç→temizle→dışa aktar zinciri |
| 16 | [solar-system](https://www.vengenceui.com/components/solar-system) | Vengence UI | Ücretsiz | Parlayan merkez düğüm, eliptik yörüngede teknoloji hapları | Hub: ortada proje, çevrede çalışan işler |
| 17 | [draw-a-path + DrawSVG](https://demos.gsap.com/demo/draw-a-path) | GSAP demoları | Ücretsiz | SVG yolu çizgi çizer gibi açar | Akış çizgilerinin scroll ile çizilmesi |
| 18 | [animate-along-a-path + MotionPath](https://demos.gsap.com/demo/animate-along-a-path) | GSAP demoları | Ücretsiz | Bir noktayı SVG yolu boyunca yürütür | Prompt düğümünden şeritlere akan token |
| 19 | [animated-beam](https://magicui.design/docs/components/animated-beam) | Magic UI | Ücretsiz | Yol boyunca ilerleyen ışık huzmesi, entegrasyon diyagramı | Hub'dan iş düğümlerine huzme |
| 20 | [led-board](https://animata.design/docs/card/led-board) | Animata | Ücretsiz | Kayan mesajlı nokta matris LED tahtası | Çalışan işler için LED durum bandı |
| 21 | [boids-ecosystem](https://animata.design/docs/background/boids-ecosystem) | Animata | Ücretsiz | İmleçten kaçan sürü; piksel agent sürüsü | Agents bölümü arka planında piksel sürüsü |
| 22 | [Orb](https://ui.elevenlabs.io/docs/components/orb) | ElevenLabs UI | Ücretsiz | Three.js shader küre; idle/çalışıyor/bitti durumları | İş başına durum küresi, teal tonlu |
| 23 | [bar-visualizer](https://ui.elevenlabs.io/docs/components/bar-visualizer) | ElevenLabs UI | Ücretsiz | Duruma göre hareket eden çubuk alanı | Piksel çubuk aktivite ölçeri |
| 24 | [Dithered avatar](https://tripwire.sh/dither-kit) | dither-kit | Ücretsiz | İsimden benzersiz simetrik piksel yaratık üretir | Her iş için piksel avatar |
| 25 | [animated-border-trail](https://animata.design/docs/motion/animated-border-trail) | Animata | Ücretsiz | Kart kenarında koşan ışık | Aktif iş kartında dönen kenar ışığı |
| 26 | [loaders (Generating/Thinking/Searching)](https://www.uicapsule.com/ui/loaders) | UICapsule | ? | 96 yükleyici, agent durumuna göre hareket (okuma, arama, araç çağrısı) | İş başına durum satırı yükleyicisi |
| 27 | [Pixel Agent Status Icons](https://vibrant.design/feed/ps5k3ai-pixel-agent-status-icons) | Vibrant Design | ? | Thinking/Searching/Writing/Running piksel ikonları | İş durum glifleri, piksel |
| 28 | [Fleet şablonu](https://fleet-template-omega.vercel.app/) | KokonutUI Pro | Ücretli | Tek cümle 4 paralel agent şeridine açılır, sonuç dolar | Hero: prompt tümceleri 4 iş şeridine açılır |
| 29 | [Agent Flow Hero](https://kokonutui.com/docs/pro) | KokonutUI Pro | Ücretli | Düğüm grafiğinde darbeler kenarlarda gezer, adımlar sonuç işler (sayfa: Pro bileşen listesi) | Akış bölümü: koşu izi grafiği |
| 30 | [hero-section-with-hub](https://ui.aceternity.com/blocks/hero-sections/hero-section-with-hub) | Aceternity | Ücretli | Merkez hub'dan araç ikonlarına animasyonlu bağlayıcı çizgiler | Hero: ortada proje, çevrede işler |


[← İçindekiler](README.md)
