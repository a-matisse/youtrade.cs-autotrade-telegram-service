# YTATS-002 · Уведомление о приостановке торгов CSFloat

26.12.2026 · Standard · Реализация, ревью и QA завершены. Ожидается подтверждение итога перед коммитом.

По [плану](architecture/plan.md) (стр. 3–7) бот принимает BARGAIN_FROZEN для YOUTRADE_PRO и отправляет отдельное сообщение на языке пользователя. Оно показывает причину паузы, начало и ожидаемое окончание в UTC, повторы подряд, маршрут, профиль и аккаунт. Доступ к торгам не меняется. См. [получатель](../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/telegram/messaging/receiver/YTNotificationReceiverService.java) (стр. 102–111, 160–173) и [шаблон](../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/telegram/menu/notification/buy/bargain/YTBargainFrozenNotifier.java) (стр. 18–46).

Имена экранируются в [общем блоке](../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/util/notification/YTSkinNotification.java) (стр. 20–37), включая прежние уведомления с этим блоком. Повторы и сроки берутся из [патча 10](../../external-patches/lis-tm/10/changes.md) (стр. 23–29). Продление без события не вызывает сообщения.

[Ревью](implementation/review-1.md) (стр. 3–9, 19) — APPROVED_WITH_FOLLOW_UP, один раунд. Осталось R1, уточнить в оглавлении количество ключей словаря с 16 до 21. [QA](testing/results.md) (стр. 3–23) — QA_PASS. В Docker на JDK 25 прошли 37 из 37 тестов, включая [три новых сценария](../../../telegram-bot/src/test/java/cs/youtrade/autotrade/client/telegram/messaging/receiver/BargainFrozenTest.java) (стр. 42–77). Реальные Redis и Telegram не использовались. Отправка после notify проверена по коду.

До включения публикации обновить все экземпляры бота. Проверять доставку по появлению сообщения у адресата и ошибкам обработки потока. [Общий потребитель](../../../telegram-bot/src/main/java/cs/youtrade/autotrade/client/util/redis/AbstractRedisConsumerService.java) (стр. 216–240) подтверждает запись до обработки, поэтому при сбое повторная доставка не гарантирована.
