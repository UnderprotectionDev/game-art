# 02 — Character and Pose Reference Experiment

## Problem Statement

İki görsel gönderebilmek, karakter kimliğiyle istenen pozun sonuçta birlikte korunacağını göstermiyor.

## Solution

Seçilen yolla karakter ve poz görselleri aynı istekte ayrı girdiler olarak denenir; gönderilen girdiler ile şövalyenin ayırt edici özelliklerinin ve istenen pozun korunup korunmadığı kaydedilir. Sonuç MVP geçişini belirlemez, MVP 2 referans davranışını besler.

## User Stories

1. Geliştirici olarak gönderilen gerçek girdi listesini görmek istiyorum. Böylece karakterle pozun ayrı girdiler olarak iletildiğini sınayabilirim.
2. Geliştirici olarak şövalyenin özellikleriyle pozu ayrı değerlendirmek istiyorum. Böylece MVP 2 için güvenilir referans davranışını seçebilirim.

## Implementation Decisions

Bu faz PRD 0 doğrulama kapsamındadır.

Deney geliştiricinin kendi ChatGPT hesabında gerçekleştirilir; çoklu görsel desteğinin veya karakter tutarlılığının başarılı olacağı önceden kabul edilmiş sayılmaz.

Aynı istekte karakter ve poz ayrı girdilerdir. Girdi kabulü, kimliğin korunması ve pozun uygulanması ayrı gözlemler olarak kaydedilir.

## Testing Decisions

Gerçek istek ve elde edilen sonuç üzerinde şövalyenin ayırt edici özellikleri ile istenen poz ayrı değerlendirilir.

- Seçilen yolun kabul ettiği gerçek girdi listesi kaydedilir. Görsel dönerse kimlik ve poz ayrı değerlendirilir. İkinci girdi reddedilirse veya çıktı alınamazsa gözlenen hata kaydedilir ve sınanamayan görsel ölçütler işaretlenir. Sonuç olumsuz olsa da MVP geçiş koşulları değişmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Ürün kodu yazılmaz; deney atılabilir bir prototiptir ve test sınırı yalnız manuel kanıttır.
- Manuel kanıt: geliştiricinin Mac’indeki gerçek ChatGPT oturumuyla yapılan denemelerin girdileri, çıktıları ve ekran görüntüleri yazılı deney kaydında saklanır.
- CI kullanılmaz; gerçek Codex hesabı hiçbir zaman CI girdisi olmaz.

## Out of Scope

- Çoklu referans desteği veya tutarlılığı varsayılmaz. MVP 2 tek görsel yedeğini muhafaza eder.

## Further Notes

- [Phase Context](../../../workflow/0-ai-access/02-multi-reference-experiment/phase-context.md)
- [Product Requirements](../../../prd/0-ai-access.md)

### Local Tickets

- [01 — Character and Pose Reference Experiment](tickets/01-character-and-pose-reference-experiment.md)
