# YTATS-002 · Независимое ревью · раунд 1

**Вердикт — APPROVED_WITH_FOLLOW_UP.** Блокирующих дефектов в реализации контракта `BARGAIN_FROZEN` не обнаружено. Одно замечание P3 к документации.

## Проверенный состав

26.12.2026, режим Standard, ветка `YTATS-002`. Основа `main` и HEAD — `8ed333b21ae89c774af0fab2a8842b1633436d2c`. Сравнение с рабочим деревом охватило пять изменённых файлов `telegram-bot`, три новых Java-файла, патч 10 в индексе и два новых документа задачи. Границы сверены с [передачей разработчика](summary-1.md) (стр. 3–7). Чужие правки исключены.

SHA-256 состава из 11 файлов — `C41F226066CEBB7EDE4C0326A41D79C933EFBCDB7E7DB339490FDFD69ADEB74A`. Вход для хеша — строки `sha256_файла  путь_от_корня` с LF, включая последний LF, UTF-8 без BOM, хеши файлов в нижнем регистре, пути отсортированы порядковым сравнением. Сам отчёт исключён.

## Результат проверки

- Поле `payload` передаётся действующему получателю. Фильтры `YOUTRADE_PRO` и `chatId` предшествуют разбору типа. Новая ветка передаёт адресата и DTO отдельному уведомителю. Изменение доступа выполняется в других ветках. [Контракт патча 10](../../../external-patches/lis-tm/10/changes.md) (стр. 5–29), [получатель](../../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/telegram/messaging/receiver/YTNotificationReceiverService.java) (стр. 95–114, 154–174).
- Уведомление локализуется на RU и EN, выводит причину, маршрут, профиль, аккаунт и счётчик из события. Времена с дробями разбираются через `Instant.parse` и отображаются в UTC с точностью до секунды. Имена экранируются при вставке в общий HTML-шаблон. Уведомитель наследует обычную отправку отдельного HTML-сообщения для каждой записи. [План](../architecture/plan.md) (стр. 5–7), [уведомитель](../../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/telegram/menu/notification/buy/bargain/YTBargainFrozenNotifier.java) (стр. 17–45), [общий шаблон](../../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/util/notification/YTSkinNotification.java) (стр. 21–40), [отправка](../../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/telegram/prototype/notification/YTTextNotifier.java) (стр. 24–51).
- Проверены три теста маршрутизации и формирования текста. В девяти существующих [XML-отчётах Surefire](../../../../telegram-bot/target/ytats002/surefire-reports/) финального прогона зафиксированы 37 тестов, 0 ошибок, 0 падений и 0 пропусков. Версия Java в [отчёте BargainFrozenTest](../../../../telegram-bot/target/ytats002/surefire-reports/TEST-cs.youtrade.autotrade.client.telegram.messaging.receiver.BargainFrozenTest.xml) — 25.0.3. SHA-256 обоих собранных словарей совпал с исходниками. В рамках ревью тесты не запускались. [BargainFrozenTest](../../../../telegram-bot/src/test/java/cs/youtrade/autotrade/client/telegram/messaging/receiver/BargainFrozenTest.java) (стр. 18–76).

## Замечание

**R1 · P3 · В оглавлении локализации устарело число ключей.** Добавление пяти ключей увеличило каждый словарь `BargainNotifications` с 16 до 21. При сверке ресурсов по оглавлению читатель получает неверный размер набора. На загрузку словарей это не влияет. Обновить число ключей в оглавлении. [Оглавление](../../../../telegram-bot/src/main/resources/i18n/README.md) (стр. 74), [RU](../../../../telegram-bot/src/main/resources/i18n/notification/BargainNotifications_ru.properties) и [EN](../../../../telegram-bot/src/main/resources/i18n/notification/BargainNotifications_en.properties) (стр. 2–22 в каждом).

## Отдельный QA

`BargainFrozenTest` заменяет `notify`, поэтому для QA остаётся проверка штатной отправки через подменённый клиент Telegram. Передать две записи через локальный Redis и проверить два отдельных сообщения нужному `chatId` в режиме HTML. Проверить и прежнее уведомление с именем, содержащим спецсимволы, поскольку оно использует тот же шаблон. При сбое формирования сообщения Redis-потребитель уже подтвердил запись и удаляет её после обработанного исключения. Это действующая семантика общего потребителя и ограничение доставки. При выпуске сначала обновить все экземпляры получателя, затем включить публикацию. [Тест](../../../../telegram-bot/src/test/java/cs/youtrade/autotrade/client/telegram/messaging/receiver/BargainFrozenTest.java) (стр. 25–39), [Redis-потребитель](../../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/util/redis/AbstractRedisConsumerService.java) (стр. 216–240), [план](../architecture/plan.md) (стр. 3, 7), [патч 10](../../../external-patches/lis-tm/10/changes.md) (стр. 3).
