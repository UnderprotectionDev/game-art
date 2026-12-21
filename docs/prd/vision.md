# Ürün vizyonu

GameArtCraft, 2D oyun geliştiricileri için yapay zekâ destekli, local-first bir masaüstü uygulamasıdır. Oyun görsellerini üretmeyi, düzenlemeyi ve proje bazında yönetmeyi tek bir çalışma ortamında toplar.

## Konumlandırma

ChatGPT ile üretilen görselleri, yerel araçlarla oyuna hazır 2D asset'lere dönüştüren masaüstü çalışma alanı. Asıl değer görseli üretmekte değil; onu tutarlı, kontrol edilebilir ve oyun motorunda kullanılabilir hâle getirmektedir.

## Kapsam

### Görsel üretimi

Pixel art ve sprite ile sınırlı değildir; tüm 2D oyun görsellerini kapsar:

- Karakterler
- Sprite'lar ve pixel art
- Objeler
- Görsel efektler
- Çevre tasarımları
- Arayüz (UI)
- Animasyonlar
- Diğer 2D oyun görselleri

### Çalışma ortamı

- Asset düzenleme
- Dosya yönetimi
- Proje organizasyonu
- Second Brain

## Yapay zekâ

- Kullanıcı, ürün kullanımı izinli olduğu doğrulandıktan sonra kendi ChatGPT hesabıyla yerel Codex App-server (stdio) üzerinden bağlanır. Codex kurulumu/oturumu CLI üzerinden tanılanır.
- Görseller GPT Image ile üretilir.
- GameArtCraft'ın kendi AI aboneliği veya kredi sistemi yoktur.

## Belgeler

- [Domain sözlüğü — GLOSSARY.md](../../GLOSSARY.md)
- [Teknoloji yığını](../tech-stack.md) ve [hedef depo ağacı](../../structure.md)
- [MVP 1 — Tekil görsel üretimi](mvp-01-single-image-production.md)
- [MVP 2 — Godot için oyun görselleri](mvp-02-godot-game-assets.md)
- [MVP 3 — Görsel üretim ve düzenleme](mvp-03-art-production-and-editing.md)
- [MVP 4 — Proje hafızası ve kütüphane](mvp-04-project-memory-and-library.md)
- [MVP 5 — Otomasyon ve teslim](mvp-05-automation-and-delivery.md)
- [Kararlar](decisions.md)
- [Kapsam dışı](out-of-scope.md)
- [Açık kararlar](open-decisions.md)
- [Referans ürünler](../references/README.md) ve [özellik havuzu](../references/feature-catalog.md)
