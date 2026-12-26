# Платёжные вебхуки в nginx

[Установщик](../../../../install-youtrade.sh) (стр. 215–222) заменяет конфигурацию целиком, поэтому ручная правка на сервере исчезала. В [шаблон nginx](../../../nginx-youtradecs.xyz.conf) (стр. 123–165) добавлены DMPay и Platega, у TryBit и Heleket снято ограничение на два проекта. Идентификатор занимает один сегмент из латинских букв, цифр, дефиса и подчёркивания. Nginx передаёт исходный URI на 127.0.0.1:17555.

| Оператор | Путь после /webhook/ | Контракт payment-service |
|---|---|---|
| DMPay | `dmpay/{project}` | [DmpayController](../../../../../youtrade.cs-payment-service/src/main/java/cs/youtrade/payment/controller/dmpay/DmpayController.java) (стр. 45–50) принимает только twister-pay |
| Platega | `platega/{project}` | [PlategaController](../../../../../youtrade.cs-payment-service/src/main/java/cs/youtrade/payment/controller/platega/PlategaController.java) (стр. 41–52) |
| Heleket | `heleket` или `heleket/{project}` | [HeleketController](../../../../../youtrade.cs-payment-service/src/main/java/cs/youtrade/payment/controller/heleket/HeleketController.java) (стр. 29–39) |
| TryBit | `trybit/notification` или `trybit/{project}/notification` | [TrybitController](../../../../../youtrade.cs-payment-service/src/main/java/cs/youtrade/payment/controller/trybit/TrybitController.java) (стр. 17–24) |

## Проверка 2026-12-26, Docker 16:31:35 UTC

В изолированном nginx:alpine без TLS с пустым proxy_params два копирования шаблона прошли nginx -t. Заглушка на 17555 подтвердила метод POST, URI с параметром и тестовый X-DMpay-Signature в 10 случаях (2 DMPay, 1 Platega, 4 Heleket, 3 TryBit). Получены 6 ожидаемых 404 для DMPay и Platega без проекта, лишнего сегмента DMPay, TryBit без notification, неизвестного оператора и /payment/create/dmpay.

Полный install и production не запускались. После установки проверить в журнале payment-service поступление POST /webhook/dmpay/twister-pay. Для нового проекта DMPay потребуется отдельная поддержка в контроллере.
