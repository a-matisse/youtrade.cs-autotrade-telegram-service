package cs.youtrade.autotrade.client.telegram.menu.start.user.portfolio.v1.history.stagep.generator;

import cs.youtrade.autotrade.client.telegram.localization.LocalizedTexts;
import cs.youtrade.autotrade.client.util.autotrade.dto.user.sell.history.sell.FcdSellHistoryFullDto;
import cs.youtrade.autotrade.client.util.autotrade.util.HistoryDateTimeFormat;
import cs.youtrade.autotrade.client.util.autotrade.util.YouTradeSoldItemMainInfoDto;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.util.CellRangeAddress;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@Component
public class TableSellHistoryGenerator extends AbstractTableHistoryGenerator<FcdSellHistoryFullDto, YouTradeSoldItemMainInfoDto> {
    @Override
    protected void addSideSummary(Sheet sheet, List<YouTradeSoldItemMainInfoDto> items, int totalColumns, LocalizedTexts translations) {
        Map<LocalDate, List<YouTradeSoldItemMainInfoDto>> byDate = new TreeMap<>();
        for (var item : items) {
            if (item == null || item.getSoldAt() == null) continue;
            LocalDate date = HistoryDateTimeFormat.parse(item.getSoldAt()).toLocalDate();
            byDate.computeIfAbsent(date, ignored -> new java.util.ArrayList<>()).add(item);
        }
        if (byDate.isEmpty()) return;

        int start = totalColumns + 1;
        var titleStyle = createHeaderStyle(sheet.getWorkbook());
        var headerStyle = createHeaderStyle(sheet.getWorkbook());
        var bodyStyle = createSideStyle(sheet.getWorkbook(), cs.youtrade.autotrade.client.util.YouTradeColorCodes.SINGLE);
        var dateStyle = sheet.getWorkbook().createCellStyle();
        dateStyle.cloneStyleFrom(bodyStyle);
        dateStyle.setDataFormat(sheet.getWorkbook().createDataFormat().getFormat("dd.mm.yyyy"));
        var percentStyle = sheet.getWorkbook().createCellStyle();
        percentStyle.cloneStyleFrom(bodyStyle);
        percentStyle.setDataFormat(sheet.getWorkbook().createDataFormat().getFormat("0.00%;[Red]-0.00%"));
        var moneyStyle = sheet.getWorkbook().createCellStyle();
        moneyStyle.cloneStyleFrom(bodyStyle);
        moneyStyle.setDataFormat(sheet.getWorkbook().createDataFormat().getFormat("$#,##0.00;[Red]-$#,##0.00"));

        Row title = sheet.getRow(3);
        if (title == null) title = sheet.createRow(3);
        title.setHeightInPoints(24);
        for (int i = 0; i < 4; i++) title.createCell(start + i).setCellStyle(titleStyle);
        title.getCell(start).setCellValue(translations.inBundle("table.history.TableSellHistory").get("sales-by-date"));
        sheet.addMergedRegion(new CellRangeAddress(3, 3, start, start + 3));
        Row header = sheet.getRow(4);
        String[] names = {translations.inBundle("table.history.TableSellHistory").get("sale-date"), translations.inBundle("table.history.TableSellHistory").get("sales"), translations.inBundle("table.history.TableSellHistory").get("return"), translations.inBundle("table.history.TableSellHistory").get("profit")};
        for (int i = 0; i < names.length; i++) {
            var cell = header.createCell(start + i);
            cell.setCellValue(names[i]);
            cell.setCellStyle(headerStyle);
        }
        int rowNumber = 5;
        for (var entry : byDate.entrySet()) {
            Row row = sheet.getRow(rowNumber);
            if (row == null) row = sheet.createRow(rowNumber);
            var sales = entry.getValue();
            BigDecimal netProfit = BigDecimal.ZERO;
            boolean complete = true;
            for (var item : sales) {
                BigDecimal exact = profitUsd(item);
                if (exact == null) complete = false;
                else netProfit = netProfit.add(exact);
            }
            var dateCell = row.createCell(start);
            dateCell.setCellValue(entry.getKey());
            dateCell.setCellStyle(dateStyle);
            setCellValues(start + 1, row, bodyStyle, Arrays.asList(
                    sales.size(), weightedReturn(sales),
                    complete ? netProfit.setScale(2, RoundingMode.HALF_UP) : null));
            row.getCell(start + 2).setCellStyle(percentStyle);
            row.getCell(start + 3).setCellStyle(moneyStyle);
            rowNumber++;
        }
        sheet.setColumnWidth(start, 18 * 256);
        sheet.setColumnWidth(start + 1, 16 * 256);
        sheet.setColumnWidth(start + 2, 18 * 256);
        sheet.setColumnWidth(start + 3, 20 * 256);
    }

    private static BigDecimal profitUsd(YouTradeSoldItemMainInfoDto item) {
        return item.getCabinetV1() == null ? null : item.getCabinetV1().usd();
    }

    // The historical percentage column remains a buy-price weighted mean.
    // Its weights never provide the basis for the USD column.
    private static BigDecimal weightedReturn(List<YouTradeSoldItemMainInfoDto> sales) {
        BigDecimal total = BigDecimal.ZERO;
        for (var sale : sales) {
            if (sale.getBuyPrice() == null || !Double.isFinite(sale.getBuyPrice()) || sale.getBuyPrice() <= 0
                    || sale.getCleanSellPercent() == null || !Double.isFinite(sale.getCleanSellPercent())) return null;
            total = total.add(BigDecimal.valueOf(sale.getBuyPrice()));
        }
        BigDecimal mean = BigDecimal.ZERO;
        for (var sale : sales) {
            var weight = BigDecimal.valueOf(sale.getBuyPrice()).divide(total, java.math.MathContext.DECIMAL128);
            mean = mean.add(weight.multiply(BigDecimal.valueOf(sale.getCleanSellPercent())));
        }
        return mean.setScale(6, RoundingMode.HALF_UP);
    }

    @Override
    protected String getReportTitle(LocalizedTexts translations) {
        return translations.inBundle("table.history.TableSellHistory").get("sales-history");
    }

    @Override
    public int fillUtil(
            int rOrd,
            Row row,
            YouTradeSoldItemMainInfoDto item,
            CellStyle style
    ) {
        List<Object> objects = Arrays.asList(
                idText(item.getTokenId()),
                idText(item.getSteamToken()),
                item.getGivenName()
        );
        return setCellValues(rOrd, row, style, objects);
    }

    @Override
    protected LocalDateTime getHistoryDate(YouTradeSoldItemMainInfoDto item) {
        return HistoryDateTimeFormat.parse(item.getSoldAt());
    }

    @Override
    public int fillDate(
            int rOrd,
            Row row,
            YouTradeSoldItemMainInfoDto item,
            CellStyle style
    ) {
        List<Object> objects = Arrays.asList(
                HistoryDateTimeFormat.parse(item.getBoughtAt()),
                HistoryDateTimeFormat.parse(item.getSoldAt())
        );
        return setCellValues(rOrd, row, style, objects);
    }

    @Override
    public int fillMain(
            int rOrd,
            Row row,
            YouTradeSoldItemMainInfoDto item,
            CellStyle style
    ) {
        List<Object> objects = Arrays.asList(
                item.getItemName()
        );
        return setCellValues(rOrd, row, style, objects);
    }

    @Override
    public int fillItem(
            int rOrd,
            Row row,
            YouTradeSoldItemMainInfoDto item,
            CellStyle style
    ) {
        List<Object> objects = Arrays.asList(
                item.getBoughtOn(),
                item.getSoldOn()
        );
        return setCellValues(rOrd, row, style, objects);
    }

    @Override
    public int fillSell(
            int rOrd,
            Row row,
            YouTradeSoldItemMainInfoDto item,
            CellStyle style
    ) {
        BigDecimal exact = profitUsd(item);
        List<Object> objects = Arrays.asList(
                item.getBuyPrice(),
                item.getCleanSellPrice(),
                item.getCleanSellPercent(),
                exact == null ? null : exact.setScale(2, RoundingMode.HALF_UP)
        );
        return setCellValues(rOrd, row, style, objects);
    }

    @Override
    public List<String> getUtilHeaders(LocalizedTexts translations) {
        return List.of("token-ID", translations.inBundle("table.history.TableSellHistory").get("steam-account"), translations.inBundle("table.history.TableSellHistory").get("account-name"));
    }

    @Override
    public List<String> getMainHeaders(LocalizedTexts translations) {
        return List.of(translations.inBundle("table.history.TableSellHistory").get("purchase-date"), translations.inBundle("table.history.TableSellHistory").get("sale-date"), translations.inBundle("table.history.TableSellHistory").get("name"));
    }

    @Override
    public List<String> getItemHeaders(LocalizedTexts translations) {
        return List.of(translations.inBundle("table.history.TableSellHistory").get("bought-on"), translations.inBundle("table.history.TableSellHistory").get("sold-on"));
    }

    @Override
    public List<String> getSellHeaders(LocalizedTexts translations) {
        return List.of("Buy, $", "Sell, $", "Profit, %", "Profit, $");
    }
}
