# Christmas Fireside · Xiaomi Smart Band 10

[Установочный файл v1.0.0](dist/christmas-fireside-v1.0.0.bin) · [Анимация](christmas-fireside-band-10.gif)

На активном экране 212 × 520 показано только время. Четыре цифры берутся из системных источников hourHigh, hourLow, minuteHigh и minuteLow. В GIF и на обложке для примера выставлено 23:59. На Always-On Display остались приглушённые цифры и двоеточие на чёрном фоне.

Огонь и искры обновляются каждые 70 мс в области 104 × 104. Пламя движется вверх за поленьями, меняет высоту и освещает кирпичи. Гирлянда мерцает каждые 280 мс. Обе последовательности повторяются через 4,2 секунды.

## Сборка

Готовые ресурсы уже лежат в assets. Из корня репозитория после установки зависимостей Toolkit выполните

```sh
npm --prefix .toolkit run band10 -- package ../projects/christmas-fireside-band-10
```

Для изменения сцены используйте background.png, placement.json и animate.py. Команда `python projects/christmas-fireside-band-10/animate.py` заново создаёт assets, layout.json и превью. Нужны NumPy, Pillow и NotoSans-Bold.ttf по пути, указанному в скрипте.

Структура файла проверена через Toolkit inspect. Воспроизведение анимации и переход в AOD на физическом браслете пока не проверены.
