package cs.youtrade.autotrade.client.util.notification;

import cs.youtrade.autotrade.client.telegram.localization.LocalizedTexts;
import cs.youtrade.autotrade.client.util.autotrade.MarketType;
import cs.youtrade.autotrade.client.util.autotrade.dto.user.params.FcdParamsGetDto;
import cs.youtrade.autotrade.client.util.emoji.DynamicEmoji;
import lombok.Data;
import lombok.EqualsAndHashCode;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;

@EqualsAndHashCode(callSuper = true)
@Data
public abstract class YTSkinNotification extends YTBaseNotification {
    private String givenName;
    private String accountName;
    private MarketType boughtOn;
    private MarketType soldOn;

    public String getTokenInfoStr(LocalizedTexts translations) {
        return String.format("""
                        %s %s
                        <blockquote>• %s: <b>%s</b>
                        • %s: <b>%s</b></blockquote>
                        """,
                        DynamicEmoji.MAP.getEmoji(),
                        getDirection(),
                        translations.get("parameters"),
                        escapeName(givenName),
                        translations.get("account"),
                        escapeName(accountName));
    }

    private static String escapeName(String name) {
        return name == null ? "—" : HtmlUtils.htmlEscape(name, StandardCharsets.UTF_8.name());
    }

    public String getDirection() {
        return FcdParamsGetDto.getDirection(boughtOn, soldOn);
    }
}
