# YTATS-001 · Реализация 1

Основа ebea39b6bf91aa30c4f8cc7ad491dd41b9efe969. Незакоммиченный снимок webapp, shared и user-docs — SHA-256 9018f031c371547d6902f75c2df59b30793b6532a6fb7b216793067126e77eac. Для воспроизведения сортировать git ls-files --cached --others --exclude-standard по этим трём каталогам, подавать по очереди путь в UTF-8 и байты файла. Сверено с main e1c189c до правок. Ранее изменённые материалы планирования сохранены.

По [плану](../architecture/plan.md) A0–A9, C01, B02 и A+ затронуты 34 отслеживаемых файла. Новые файлы webapp — scripts/check-interface.mjs, src/components/portfolio/historyCurve.ts и updates.ts, src/components/ui/ChartTooltip.tsx и MoneyGroup.tsx, src/hooks/preferences.ts и useChartCursor.ts. Изменены только фронтенды, общий слой, проверки, lock и материалы задачи. Вынесены расчёты истории, общая инспекция, обновления и проверка настроек. API и финансовые формулы сохранены. Список позиций по-прежнему только на ПК.

Docker webapp build с prerender, VitePress build, lint с двумя прежними предупреждениями, npm audit без замечаний. Startup после перехода на ссылку футера прошёл. Базовый замер 360 px дал 386 px scrollWidth, tooltip x −37,5 и скачок 110,78 px. В первом повторе сдвиг 0. Web-auth уточняется после добавления привязки к наблюдению, браузерная матрица в работе. Не считать версию принятой до [QA](../testing/results.md).
