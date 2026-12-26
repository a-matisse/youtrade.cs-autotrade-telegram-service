package cs.youtrade.autotrade.client.telegram.messaging.receiver;

import cs.youtrade.autotrade.client.telegram.localization.BotTexts;
import cs.youtrade.autotrade.client.telegram.menu.notification.buy.bargain.YTBargainFrozenNotifier;
import cs.youtrade.autotrade.client.telegram.prototype.UserInitializer;
import cs.youtrade.autotrade.client.telegram.prototype.UserRegistry;
import cs.youtrade.autotrade.client.telegram.prototype.data.UserData;
import cs.youtrade.autotrade.client.telegram.prototype.data.UserLanguage;
import cs.youtrade.autotrade.client.util.emoji.DynamicEmoji;
import cs.youtrade.autotrade.client.util.notification.buy.YTBargainFrozenNotification;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class BargainFrozenTest {
    private static final String PAYLOAD = """
            {"product":"YOUTRADE_PRO","type":"BARGAIN_FROZEN","tdId":123,"chatId":123456789,
             "givenName":"Moderate","accountName":"Account 1","accountId":456,
             "boughtOn":"CSFLOAT","soldOn":"MARKET_CSGO","repeatCount":2,
             "frozenAt":"2026-12-26T20:40:00Z","unfreezeAt":"2026-12-27T02:40:00Z"}
            """;

    private final UserRegistry users = new UserRegistry();
    private final UserData recipient = users.put(123456789L, UserData::new);
    private final List<String> messages = new ArrayList<>();
    private final YTBargainFrozenNotifier notifier = new YTBargainFrozenNotifier(null, null, new BotTexts()) {
        @Override
        public void notify(UserData user, YTBargainFrozenNotification data) {
            assertSame(recipient, user);
            assertEquals(user.getChatId(), data.getChatId());
            assertEquals(456L, data.getAccountId());
            messages.add(getText(user, data));
        }
    };
    private final YTNotificationReceiverService receiver = new YTNotificationReceiverService(
            null, null, null, null, users, null, null, null, null, null, null, null, null, null,
            new UserInitializer(null), null, null, null, null, null, null, null, null, notifier, null, null);

    @Test
    void routesFreezeWithoutChangingBargainAccess() {
        recipient.setLanguage(UserLanguage.RU);
        recipient.setBargainAccess(true, null);
        assertTrue(receiver.consume(PAYLOAD, null));
        assertEquals(1, messages.size());
        String text = messages.getFirst();
        assertTrue(text.startsWith(DynamicEmoji.MARKET_MARKET.getEmoji()
                + " <b>Торги на CSFloat приостановлены</b>\n\n<blockquote>"
                + DynamicEmoji.BULLET_YELLOW.getEmoji() + " Причина: <b>Слишком частые предложения</b>\n"
                + DynamicEmoji.CLOCK.getEmoji() + " от <b>26.12 20:40</b> до <b>27.12 02:40</b> UTC\n"
                + DynamicEmoji.BULLET_YELLOW.getEmoji() + " Повторов подряд: <b>2</b></blockquote>\n\n"
                + DynamicEmoji.MAP.getEmoji()), text);
        assertTrue(text.contains("Moderate") && text.contains("Account 1"));
        assertTrue(text.contains("→") && text.contains("Market.CS"));
        assertTrue(recipient.isBargainAllowed());
    }

    @Test
    void rendersFirstFreezeWithFractionalSecondsAndEscapedNames() {
        recipient.setLanguage(UserLanguage.EN);
        String payload = PAYLOAD.replace("00Z", "00.123456789Z")
                .replace("Count\":2", "Count\":0")
                .replace("Moderate", "A&B").replace("Account 1", "<test>");
        assertTrue(receiver.consume(payload, null));
        String text = messages.getFirst();
        assertTrue(text.startsWith(DynamicEmoji.MARKET_MARKET.getEmoji()
                + " <b>CSFloat bargaining paused</b>\n\n<blockquote>"));
        assertTrue(text.contains("Reason: <b>Offers sent too frequently</b>"));
        assertTrue(text.contains("Consecutive repeats: <b>0</b>"));
        assertTrue(text.contains("from <b>26.12 20:40</b> to <b>27.12 02:40</b> UTC"));
        assertTrue(text.contains("A&amp;B") && text.contains("&lt;test&gt;"));
    }

    @Test
    void skipsOtherProductsAndMissingRecipients() {
        assertFalse(receiver.consume(PAYLOAD.replace("YOUTRADE_PRO", "YOUTRADE_LITE"), null));
        assertFalse(receiver.consume(PAYLOAD.replace("123456789", "null"), null));
        assertFalse(receiver.consume(PAYLOAD.replace("\"chatId\":123456789,", ""), null));
        assertTrue(messages.isEmpty());
    }
}
