package cs.youtrade.autotrade.client.util.autotrade.util;

import cs.youtrade.autotrade.client.util.autotrade.MarketType;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class YouTradeSoldItemMainInfoDto {
    private Long tokenId;
    private String steamToken;
    private String givenName;
    private String boughtAt;
    private String soldAt;
    private String itemName;
    private MarketType boughtOn;
    private MarketType soldOn;
    private Double buyPrice;
    private Double cleanSellPrice;
    private Double cleanSellPercent;
    private CabinetV1 cabinetV1;

    public record CabinetV1(String method, String currency, Integer scale, String amount) {
        public BigDecimal usd() {
            if (!"V1".equals(method) || !"USD".equals(currency) || scale == null || amount == null
                    || amount.length() > 64 || !amount.matches("-?[0-9]+(?:[.][0-9]+)?")) return null;
            var value = new BigDecimal(amount);
            return value.scale() == scale ? value : null;
        }
    }
}
