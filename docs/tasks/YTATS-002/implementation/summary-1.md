# YTATS-002 · Раунд 1

Основа и HEAD 8ed333b21ae89c774af0fab2a8842b1633436d2c. Границы — git diff HEAD -- telegram-bot docs/external-patches/lis-tm/10 и git ls-files --others --exclude-standard telegram-bot docs/tasks/YTATS-002. Вне задачи остаются общие инструкции, README, roadmap, YTATS-001 и docs-agent-instructions.

По [плану](../architecture/plan.md) добавлены тип и диспетчеризация BARGAIN_FROZEN, YTBargainFrozenNotification, YTBargainFrozenNotifier и пара BargainNotifications. Экранирование в YTSkinNotification.getTokenInfoStr также защищает имена в остальных уведомлениях этого шаблона. BargainFrozenTest подменяет отправку на границе notify.

Docker maven:3.9.15-eclipse-temurin-25, mvn -B -ntp -o test с локальным кэшем. Первый прогон ytats002-test, 37 успешно, 0 пропусков. Повтор ytats002-full с финальными ресурсами и отчётами в telegram-bot/target/ytats002/surefire-reports. Без внешних операций.
