package cs.youtrade.autotrade.client.util.notification.buy;

import cs.youtrade.autotrade.client.util.notification.YTSkinNotification;
import lombok.Getter;

@Getter
public class YTBargainFrozenNotification extends YTSkinNotification {
    private Long accountId;
    private String frozenAt;
    private String unfreezeAt;
    private int repeatCount;
}
