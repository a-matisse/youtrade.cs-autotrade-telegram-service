package cs.youtrade.autotrade.client.telegram.menu.notification.buy.bargain;

import cs.youtrade.autotrade.client.telegram.localization.BotTexts;
import cs.youtrade.autotrade.client.telegram.prototype.data.UserData;
import cs.youtrade.autotrade.client.telegram.prototype.notification.YTTextNotifier;
import cs.youtrade.autotrade.client.telegram.prototype.sender.text.UserTextMessageSender;
import cs.youtrade.autotrade.client.util.emoji.DynamicEmoji;
import cs.youtrade.autotrade.client.util.notification.buy.YTBargainFrozenNotification;
import org.springframework.stereotype.Component;
import org.telegram.telegrambots.meta.generics.TelegramClient;

import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;

@Component
public class YTBargainFrozenNotifier extends YTTextNotifier<YTBargainFrozenNotification> {
    private static final DateTimeFormatter UTC_TIME = DateTimeFormatter
            .ofPattern("dd.MM HH:mm", Locale.ROOT)
            .withZone(ZoneOffset.UTC);

    public YTBargainFrozenNotifier(UserTextMessageSender sender, TelegramClient bot, BotTexts botTexts) {
        super(sender, bot, botTexts);
    }

    @Override
    public String getText(UserData user, YTBargainFrozenNotification data) {
        var texts = botTexts.forUser(user, "notification.BargainNotifications");
        String interval = texts.format("freeze-interval", Map.of(
                "from", formatTime(data.getFrozenAt()),
                "to", formatTime(data.getUnfreezeAt())));
        return String.format("""
                        %s <b>%s</b>

                        <blockquote>%s %s: <b>%s</b>
                        %s %s
                        %s %s: <b>%d</b></blockquote>

                        %s
                        """,
                DynamicEmoji.MARKET_MARKET.getEmoji(), texts.get("bargain-frozen"),
                DynamicEmoji.BULLET_YELLOW.getEmoji(), texts.get("reason"), texts.get("freeze-reason"),
                DynamicEmoji.CLOCK.getEmoji(), interval,
                DynamicEmoji.BULLET_YELLOW.getEmoji(), texts.get("repeat-count"), data.getRepeatCount(),
                data.getTokenInfoStr(texts.inBundle("notification.SkinNotification")));
    }

    private static String formatTime(String timestamp) {
        return "<b>" + UTC_TIME.format(Instant.parse(timestamp)) + "</b>";
    }
}
