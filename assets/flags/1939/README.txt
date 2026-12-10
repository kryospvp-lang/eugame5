1939 Senaryoları (1939_hist / 1939_alt) İçin Tarihî SVG Bayrak Klasörü
========================================================================

Bu klasöre Wikimedia Commons'tan indirdiğiniz döneme uygun SVG bayrakları
`src/shared/data/flagMap.json` içindeki `historical1939File` isimleriyle koyabilirsiniz.

Örnek dosya adları:
- germany_1939.svg (Almanya)
- ussr_1939.svg (Sovyetler Birliği)
- italy_kingdom_1939.svg (İtalya Krallığı)
- spain_1939.svg (İspanya)
- yugoslavia_1939.svg (Yugoslavya Krallığı)
- roc_1939.svg (Çin Cumhuriyeti)
- ...ve diğerleri (tam liste flagMap.json içindedir)

Çözümleme Sırası:
1. Senaryo 1939 ise önce `assets/flags/1939/<historical1939File>` aranır.
2. Bulunamazsa `assets/flags/modern/<iso2>.svg` (flag-icons MIT paketi) kullanılır.
3. O da bulunamazsa nötr gri "bayrak yok" simgesi gösterilir. Asla kodla bayrak çizilmez.
