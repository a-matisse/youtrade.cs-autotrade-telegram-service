package cs.youtrade.autotrade.client.telegram.messaging.receiver;

import com.google.gson.Gson;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import cs.youtrade.autotrade.client.telegram.menu.UserMenu;
import cs.youtrade.autotrade.client.telegram.menu.notification.balance.YTBalanceMarketFailedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.YTBuyCompletedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.balance.YTBalanceMarketPayoutNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.YTBuyFailedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.bargain.YTBargainAcceptedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.bargain.YTBargainCreatedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.bargain.YTBargainFailedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.bargain.YTBargainFrozenNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.general.YTWaitNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.general.YTAccessNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.mafile.YTMaFileDeletedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.payment.YTPaymentNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.portfolio.YTInvBaseRestrictNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.portfolio.YTInvChangedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.portfolio.YTInvDeletedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.portfolio.YTInvUploadNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.sell.YTSellAddedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.sell.YTSellCompletedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.sell.YTSellFailedNotifier;
import cs.youtrade.autotrade.client.telegram.menu.notification.welcome.YTWelcomeMessageState;
import cs.youtrade.autotrade.client.telegram.messaging.dto.UserStateData;
import cs.youtrade.autotrade.client.telegram.prototype.StateRegistry;
import cs.youtrade.autotrade.client.telegram.prototype.UserInitializer;
import cs.youtrade.autotrade.client.telegram.prototype.UserRegistry;
import cs.youtrade.autotrade.client.telegram.prototype.data.UserData;
import cs.youtrade.autotrade.client.util.minio.MinIOFileDownloadService;
import cs.youtrade.autotrade.client.util.minio.dto.MinIODto;
import cs.youtrade.autotrade.client.util.minio.dto.MinIOInputStream;
import cs.youtrade.autotrade.client.util.notification.*;
import cs.youtrade.autotrade.client.util.notification.buy.YTBargainNotification;
import cs.youtrade.autotrade.client.util.notification.buy.YTBargainFrozenNotification;
import cs.youtrade.autotrade.client.util.notification.buy.YTBuyCompletedNotification;
import cs.youtrade.autotrade.client.util.notification.buy.YTBuyFailedNotification;
import cs.youtrade.autotrade.client.util.notification.general.YTWaitNotification;
import cs.youtrade.autotrade.client.util.notification.mafile.YTMaFileDeleteNotification;
import cs.youtrade.autotrade.client.util.notification.portfolio.YTChangeNotification;
import cs.youtrade.autotrade.client.util.notification.portfolio.YTDeleteNotification;
import cs.youtrade.autotrade.client.util.notification.portfolio.YTInvBaseRestrictNotification;
import cs.youtrade.autotrade.client.util.notification.portfolio.YTInvUploadNotification;
import cs.youtrade.autotrade.client.util.notification.sell.YTSellAddedNotification;
import cs.youtrade.autotrade.client.util.notification.sell.YTSellCompletedNotification;
import cs.youtrade.autotrade.client.util.notification.sell.YTSellFailedNotification;
import cs.youtrade.autotrade.client.util.redis.IRedisConsumer;
import cs.youtrade.telegram.buttons.sender.BaseSendMessageService;
import cs.youtrade.telegram.buttons.sender.MessageInfoDto;
import cs.youtrade.ytrest.gson.GsonConfig;
import lombok.RequiredArgsConstructor;
import lombok.extern.log4j.Log4j2;
import org.springframework.stereotype.Service;
import org.telegram.telegrambots.meta.api.methods.ParseMode;
import org.telegram.telegrambots.meta.api.methods.send.SendDocument;
import org.telegram.telegrambots.meta.api.methods.send.SendMessage;
import org.telegram.telegrambots.meta.api.methods.send.SendPhoto;
import org.telegram.telegrambots.meta.generics.TelegramClient;

@Service
@RequiredArgsConstructor
@Log4j2
public class YTNotificationReceiverService implements IRedisConsumer<YTAnyNotification> {
    private static final Gson GSON = GsonConfig.createGson();
    private final MinIOFileDownloadService minIOFileDownloadService;
    private final BaseSendMessageService sendMessage;
    private final TelegramClient bot;
    private final StateRegistry stateRegistry;
    private final UserRegistry userRegistry;
    // Вспомогательные сервисы уведомлений
    private final YTPaymentNotifier paymentNotifier;
    private final YTBalanceMarketPayoutNotifier balanceMarketPayoutNotifier;
    private final YTBalanceMarketFailedNotifier balanceMarketFailedNotifier;
    private final YTBuyCompletedNotifier buyCompletedNotifier;
    private final YTBuyFailedNotifier buyFailedNotifier;
    private final YTSellAddedNotifier sellAddedNotifier;
    private final YTSellCompletedNotifier sellCompletedNotifier;
    private final YTSellFailedNotifier sellFailedNotifier;
    private final YTMaFileDeletedNotifier maFileDeletedNotifier;
    private final UserInitializer userInitializer;
    private final YTInvBaseRestrictNotifier baseRestrictNotifier;
    private final YTInvChangedNotifier changedNotifier;
    private final YTInvDeletedNotifier deletedNotifier;
    private final YTInvUploadNotifier uploadNotifier;
    private final YTWaitNotifier waitNotifier;
    private final YTBargainCreatedNotifier bargainCreatedNotifier;
    private final YTBargainAcceptedNotifier bargainAcceptedNotifier;
    private final YTBargainFailedNotifier bargainFailedNotifier;
    private final YTBargainFrozenNotifier bargainFrozenNotifier;
    private final YTAccessNotifier accessNotifier;
    private final YTWelcomeMessageState welcomeMessageState;

    @Override
    public boolean shouldDeserialize() {
        return false;
    }

    @Override
    public boolean consume(String payload, YTAnyNotification data) {
        JsonObject json = JsonParser.parseString(payload).getAsJsonObject();
        ProductType productType = GSON.fromJson(json.get("product"), ProductType.class);
        if (productType != ProductType.YOUTRADE_PRO)
            return false;
        if (!json.has("chatId") || json.get("chatId").isJsonNull())
            return false;
        // Getting user for replacing-notifiers
        Long chatId = GSON.fromJson(json.get("chatId"), Long.class);
        UserData user = userRegistry.getOrCreateUser(chatId, userInitializer::initUser);
        YTNotificationType notificationType = YTNotificationType.valueOf(json.get("type").getAsString());
        // ToDo: Сделать через Map по YTNotificationType
        //       + перенести в классы метод парса из JSON
        switch (notificationType) {
            case USER_CREATED ->
                    welcomeMessageState.executeOnState(bot, user, null,
                            GSON.fromJson(json, YTUserCreatedNotification.class));
            case MESSAGE ->
                    consumeMessage(GSON.fromJson(json, YTMessageNotification.class));
            case BALANCE ->
                    consumeBalance(GSON.fromJson(json, YTBalanceNotification.class));
            case BALANCE_MARKET_PAYOUT ->
                    balanceMarketPayoutNotifier.notify(user,
                            GSON.fromJson(json, YTBalanceMarketPayoutNotification.class));
            case BALANCE_MARKET_FAILED ->
                    balanceMarketFailedNotifier.notify(user,
                            GSON.fromJson(json, YTBalanceMarketFailedNotification.class));
            case PAYMENT ->
                    paymentNotifier.notify(user, GSON.fromJson(json, YTPaymentNotification.class));
            case BUY_COMPLETED ->
                    buyCompletedNotifier.notify(user, GSON.fromJson(json, YTBuyCompletedNotification.class));
            case BUY_FAILED ->
                    buyFailedNotifier.notify(user, GSON.fromJson(json, YTBuyFailedNotification.class));
            case SELL_ADDED ->
                    sellAddedNotifier.notify(user, GSON.fromJson(json, YTSellAddedNotification.class));
            case SELL_COMPLETED ->
                    sellCompletedNotifier.notify(user, GSON.fromJson(json, YTSellCompletedNotification.class));
            case SELL_FAILED ->
                    sellFailedNotifier.notify(user, GSON.fromJson(json, YTSellFailedNotification.class));
            case MAFILE_DELETED ->
                    maFileDeletedNotifier.notify(user, GSON.fromJson(json, YTMaFileDeleteNotification.class));
            case ITEM_CHANGED ->
                    changedNotifier.notify(user, GSON.fromJson(json, YTChangeNotification.class));
            case ITEM_REMOVED ->
                    deletedNotifier.notify(user, GSON.fromJson(json, YTDeleteNotification.class));
            case PORTFOLIO_ALLOWED ->
                    baseRestrictNotifier.notify(user, GSON.fromJson(json, YTInvBaseRestrictNotification.class));
            case PORTFOLIO_RESTRICTED ->
                    baseRestrictNotifier.notify(user, GSON.fromJson(json, YTInvBaseRestrictNotification.class));
            case PORTFOLIO_UPLOADED ->
                    uploadNotifier.notify(user, GSON.fromJson(json, YTInvUploadNotification.class));
            case WAIT ->
                    waitNotifier.notify(user, GSON.fromJson(json, YTWaitNotification.class));
            case BARGAIN_CREATED ->
                    bargainCreatedNotifier.notify(user, GSON.fromJson(json, YTBuyCompletedNotification.class));
            case BARGAIN_ACCEPTED ->
                    bargainAcceptedNotifier.notify(user, GSON.fromJson(json, YTBargainNotification.class));
            case BARGAIN_FAILED ->
                    bargainFailedNotifier.notify(user, GSON.fromJson(json, YTBargainNotification.class));
            case BARGAIN_FROZEN ->
                    bargainFrozenNotifier.notify(user, GSON.fromJson(json, YTBargainFrozenNotification.class));
            case USER_BLOCKED, USER_UNBLOCKED, BARGAIN_ACCESS_GRANTED, BARGAIN_ACCESS_REVOKED -> {
                YTAccessNotification access = GSON.fromJson(json, YTAccessNotification.class);
                switch (notificationType) {
                    case USER_BLOCKED -> user.setBlockedUntil(access.getUntil());
                    case USER_UNBLOCKED -> user.setBlockedUntil(null);
                    case BARGAIN_ACCESS_GRANTED -> user.setBargainAccess(true, access.getUntil());
                    case BARGAIN_ACCESS_REVOKED -> user.setBargainAccess(false, null);
                    default -> { }
                }
                accessNotifier.notify(user, access);
            }
        }
        return true;
    }

    private void consumeMessage(YTMessageNotification data) {
        if (isObsoleteItemReadinessMessage(data)) {
            if (data.getDocument() != null) minIOFileDownloadService.deleteFile(data.getDocument());
            if (data.getImage() != null) minIOFileDownloadService.deleteFile(data.getImage());
            return;
        }
        var type = YTMessageType.fromYouTradeNotification(data);
        switch (type) {
            case TEXT -> consumeText(data);
            case IMAGE -> consumeImage(data);
            case DOCUMENT -> consumeDocument(data);
            default -> consumeError(data);
        }
    }

    private boolean isObsoleteItemReadinessMessage(YTMessageNotification data) {
        String text = data.getText();
        return text != null && (
                text.contains("Предметы будут готовы к продаже после разбана")
                        || text.contains("Предметы будут доступны для переноса в инвентарь")
                        || text.equals("Не удалось отправить статистику по вашим параметрам")
        );
    }

    private void consumeBalance(YTBalanceNotification data) {
        // Получение состояния
        var user = userRegistry.getOrCreateUser(data.getChatId(), userInitializer::initUser);
        UserStateData stateData = stateRegistry.getState(user);
        // Выполнение алгоритма с учетом прошлого состояния
        var newState = UserMenu.NOTIFICATION_BALANCE;
        stateRegistry.getNotification(newState).executeOnState(bot, user, stateData, data);
        // Сохранение нового состояния
        stateData.setMenuState(newState);
        stateRegistry.put(user, stateData);
    }

    private void consumeText(YTMessageNotification data) {
        long chatId = data.getChatId();
        // Сборка сообщения и отправка
        MessageInfoDto messageInfo = MessageInfoDto.text(bot, chatId, () -> buildText(data), null);
        sendMessage.sendMessage(messageInfo);
    }

    private void consumeImage(YTMessageNotification data) {
        long chatId = data.getChatId();
        // Сборка сообщения и отправка
        MessageInfoDto messageInfo = MessageInfoDto.photo(bot, chatId, () -> buildPhoto(data), null);
        sendMessage.sendMessage(messageInfo);
    }

    private void consumeDocument(YTMessageNotification data) {
        // Получение chatId
        long chatId = data.getChatId();
        // Сборка сообщения и отправка
        MessageInfoDto messageInfo = MessageInfoDto.doc(bot, chatId, () -> buildDocument(data), null);
        sendMessage.sendMessage(messageInfo);
    }

    private SendMessage buildText(YTMessageNotification data) {
        var builder = SendMessage
                .builder()
                .parseMode(ParseMode.HTML);
        // Добавление chatId
        long chatId = data.getChatId();
        builder.chatId(chatId);
        // Добавление текста
        String text = data.getText();
        if (text == null) {
            log.error("[notification-receiver] Can't create SendMessage without text");
            consumeError(data);
            return null;
        }
        builder.text(text);
        return builder.build();
    }

    private SendPhoto buildPhoto(YTMessageNotification data) {
        try {
            var builder = SendPhoto.builder().parseMode(ParseMode.HTML);
            // Получение chatId
            long chatId = data.getChatId();
            builder.chatId(chatId);
            // Получение изображения
            var image = fetchAndDeleteFile(data.getImage());
            if (image == null) {
                log.error("[notification-receiver] Can't create SendPhoto: no image");
                consumeText(data);
                return null;
            }
            builder.photo(image.getFile());
            // Получение текста
            String text = data.getText();
            if (text != null && !text.isBlank()) builder.caption(text);
            // Закрываем фото
            image.close();
            return builder.build();
        } catch (Exception e) {
            log.error("[notification-receiver] Can't create SendPhoto", e);
            return null;
        }
    }

    private SendDocument buildDocument(YTMessageNotification data) {
        try {
            var builder = SendDocument.builder().parseMode(ParseMode.HTML);
            // Получение chatId
            long chatId = data.getChatId();
            builder.chatId(chatId);
            // Получение документа
            var doc = fetchAndDeleteFile(data.getDocument());
            if (doc == null) {
                log.error("[notification-receiver] Can't create SendDocument: no doc");
                consumeImage(data);
                return null;
            }
            builder.document(doc.getFile());
            // Получение текста
            String text = data.getText();
            if (text != null && !text.isBlank()) builder.caption(text);
            // Получение изображения
            if (data.getImage() != null) {
                data.setText("");
                consumeImage(data);
            }
            // Закрываем документ
            doc.close();
            return builder.build();
        } catch (Exception e) {
            log.error("[notification-receiver] Can't create SendDocument", e);
            return null;
        }
    }

    private void consumeError(YTMessageNotification data) {
        log.error("[notification-receiver] No data by td.id={} and td.chatId={}", data.getTdId(), data.getChatId());
    }

    private MinIOInputStream fetchAndDeleteFile(MinIODto dto) {
        return minIOFileDownloadService.fetchAndDeleteFile(dto);
    }
}
