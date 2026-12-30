package cs.youtrade.autotrade.client.telegram.menu.start.user.portfolio.v1.history.stagep.generator;

import com.google.gson.Gson;
import cs.youtrade.autotrade.client.telegram.localization.BotTexts;
import cs.youtrade.autotrade.client.telegram.prototype.data.UserLanguage;
import cs.youtrade.autotrade.client.util.autotrade.util.YouTradeSoldItemMainInfoDto;
import cs.youtrade.autotrade.client.util.autotrade.util.YouTradeSoldItemMainInfoDto.CabinetV1;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class TableSellHistoryGeneratorTest {
    private final TableSellHistoryGenerator report = new TableSellHistoryGenerator();

    private YouTradeSoldItemMainInfoDto sale(String amount) {
        var row = new Gson().fromJson("""
                {"buyPrice":100.0,"cleanSellPrice":120.0,"cleanSellPercent":0.12759643916913946,
                 "soldAt":"2026-03-29T12:00:00","cabinetV1":{"method":"V1","currency":"USD",
                 "scale":5,"amount":"%s"}}
                """.formatted(amount), YouTradeSoldItemMainInfoDto.class);
        return row;
    }

    @Test void exactRowsAndDailySummarySurviveWorkbookRoundTrip() throws Exception {
        var output = new ByteArrayOutputStream();
        try (var book = new XSSFWorkbook()) {
            var sheet = book.createSheet();
            var rows = List.of(sale("12.90000"), sale("0.00500"), sale("0.00500"), sale("-0.50000"));
            sheet.createRow(4);
            for (int i = 0; i < rows.size(); i++)
                report.fillSell(0, sheet.createRow(i + 5), rows.get(i), book.createCellStyle());
            report.addSideSummary(sheet, rows, 4, new BotTexts().forLanguage(UserLanguage.RU, "table.history.TableSellHistory"));
            book.write(output);
        }
        try (var book = new XSSFWorkbook(new ByteArrayInputStream(output.toByteArray()))) {
            var sheet = book.getSheetAt(0);
            assertEquals(12.90, sheet.getRow(5).getCell(3).getNumericCellValue());
            assertEquals(0.01, sheet.getRow(6).getCell(3).getNumericCellValue());
            assertEquals(-0.50, sheet.getRow(8).getCell(3).getNumericCellValue());
            assertEquals(12.41, sheet.getRow(5).getCell(8).getNumericCellValue());
            assertEquals(0.127596, sheet.getRow(5).getCell(7).getNumericCellValue());
        }
    }

    @Test void missingOrUnrecognizedV1DoesNotInventProfit() throws Exception {
        var missing = sale("12.90000");
        missing.setCabinetV1(null);
        try (var book = new XSSFWorkbook()) {
            var sheet = book.createSheet();
            sheet.createRow(4);
            report.fillSell(0, sheet.createRow(5), missing, book.createCellStyle());
            report.addSideSummary(sheet, List.of(sale("12.90000"), missing), 4,
                    new BotTexts().forLanguage(UserLanguage.RU, "table.history.TableSellHistory"));
            assertEquals("", sheet.getRow(5).getCell(3).getStringCellValue());
            assertEquals("", sheet.getRow(5).getCell(8).getStringCellValue());
            assertEquals(2, sheet.getRow(5).getCell(6).getNumericCellValue());
        }
        assertNull(new CabinetV1("V2", "USD", 2, "1.00").usd());
        assertNull(new CabinetV1("V1", "EUR", 2, "1.00").usd());
        assertNull(new CabinetV1("V1", "USD", 2, "1.000").usd());
        assertNull(new CabinetV1("V1", "USD", 2, "1e5").usd());
    }
}
