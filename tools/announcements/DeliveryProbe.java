import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import cs.youtrade.autotrade.client.telegram.messaging.receiver.YTNotificationReceiverService;
import cs.youtrade.autotrade.client.telegram.prototype.UserInitializer;
import cs.youtrade.autotrade.client.telegram.prototype.UserRegistry;
import cs.youtrade.autotrade.client.telegram.prototype.data.UserData;
import cs.youtrade.autotrade.client.util.minio.MinIOFileDownloadService;
import cs.youtrade.autotrade.client.util.minio.dto.MinIOInputStream;
import cs.youtrade.autotrade.client.util.notification.YTMessageNotification;
import cs.youtrade.telegram.buttons.sender.BaseSendMessageService;
import cs.youtrade.telegram.buttons.sender.MessageInfoDto;
import cs.youtrade.ytrest.gson.GsonConfig;
import org.telegram.telegrambots.meta.api.methods.send.SendMessage;
import org.telegram.telegrambots.meta.api.methods.send.SendPhoto;
import org.telegram.telegrambots.meta.generics.TelegramClient;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.channels.Channels;
import java.nio.channels.ClosedChannelException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;

import static org.mockito.Mockito.*;

// Standalone characterization test. No Spring, Redis, real bucket or Telegram transport.
public class DeliveryProbe {
    private static void check(boolean ok) {
        if (!ok) throw new AssertionError();
    }

    // Stop at the TelegramClient.execute boundary without synthesizing a delivery receipt.
    private static class Captured extends RuntimeException {
        final Object request;
        Captured(Object request) { this.request = request; }
    }

    private static Object capture(BaseSendMessageService sender, MessageInfoDto info) throws Exception {
        var method = BaseSendMessageService.class.getDeclaredMethod("sendMessageSingle",
                TelegramClient.class, MessageInfoDto.class);
        method.setAccessible(true);
        try {
            method.invoke(sender, info.getBot(), info);
            throw new AssertionError("Expected synthetic client");
        } catch (InvocationTargetException ex) {
            if (ex.getCause() instanceof Captured result) return result.request;
            throw ex;
        }
    }

    public static void main(String[] args) throws Exception {
        Path dir = Path.of(args[0]);
        var draft = JsonParser.parseString(Files.readString(dir.resolve("prepared.json"))).getAsJsonObject();
        var raw = JsonParser.parseString(Files.readString(dir.resolve("editor.json"))).getAsJsonObject();
        var photo = Files.readAllBytes(dir.resolve("fixture.png"));
        var html = draft.get("caption").getAsString();
        var button = draft.getAsJsonObject("reply_markup").getAsJsonArray("inline_keyboard")
                .get(0).getAsJsonArray().get(0).getAsJsonObject();
        check(button.get("text").equals(raw.getAsJsonObject("button").get("label")));
        check(button.get("url").equals(raw.getAsJsonObject("button").get("url")));
        check(draft.get("parse_mode").getAsString().equals("HTML"));
        check(html.contains("<b>") && html.contains("<i>"));
        System.out.println("Editor -> prepared: button label and URL match, HTML includes mixed styles");

        var client = (TelegramClient) Proxy.newProxyInstance(TelegramClient.class.getClassLoader(),
                new Class<?>[]{TelegramClient.class}, (proxy, method, params) -> {
                    if (!method.getName().equals("execute")) throw new AssertionError(method.getName());
                    throw new Captured(params[0]);
                });
        var queue = new LinkedBlockingQueue<MessageInfoDto>();
        var sender = BaseSendMessageService.builder().messageQueue(queue).build(); // never run the scheduler
        var files = mock(MinIOFileDownloadService.class);
        when(files.fetchAndDeleteFile(any())).thenCallRealMethod();
        var registry = new UserRegistry();
        registry.put(0L, UserData::new);
        var deps = Map.of(MinIOFileDownloadService.class, files, TelegramClient.class, client,
                BaseSendMessageService.class, sender, UserRegistry.class, registry,
                UserInitializer.class, new UserInitializer(null));
        var constructor = YTNotificationReceiverService.class.getConstructors()[0];
        var receiver = (YTNotificationReceiverService) constructor.newInstance(
                Arrays.stream(constructor.getParameterTypes()).map(deps::get).toArray());

        // Test adapter only. Zero is a local sentinel. No recipient lookup.
        var payload = new JsonObject();
        payload.addProperty("product","YOUTRADE_PRO");
        payload.addProperty("type","MESSAGE");
        payload.addProperty("chatId",0);
        payload.addProperty("text",html);
        payload.add("reply_markup",draft.get("reply_markup"));
        payload.add("image",JsonParser.parseString("{\"bucket\":\"fixture\",\"fileName\":\"fixture.png\"}"));
        var gson = GsonConfig.createGson();
        var dto = gson.fromJson(payload, YTMessageNotification.class);
        check(!gson.toJsonTree(dto).getAsJsonObject().has("reply_markup"));
        check(dto.getText().equals(html) && dto.getImage() != null);
        System.out.println("YTMessageNotification: text and image ref retained, reply_markup dropped");

        InputStream permissive = new ByteArrayInputStream(photo);
        InputStream strict = Channels.newInputStream(Channels.newChannel(new ByteArrayInputStream(photo)));
        when(files.getFile(any())).thenReturn(new MinIOInputStream("fixture.png",permissive),
                new MinIOInputStream("fixture.png",strict), null);
        for (var stream : new InputStream[]{permissive,strict}) {
            check(receiver.consume(payload.toString(),null));
            var request = (SendPhoto) capture(sender,queue.remove());
            check(html.equals(request.getCaption()) && "html".equals(request.getParseMode()));
            check(request.getReplyMarkup() == null && request.getPhoto().getNewMediaStream() == stream);
            if (stream == permissive) {
                check(Arrays.equals(photo,stream.readAllBytes()));
                System.out.println("SendPhoto: HTML equal, photo bytes equal ("+photo.length+"), no button, close-tolerant input");
            } else {
                try {
                    stream.readAllBytes();
                    throw new AssertionError("Reassess early close if fixed");
                } catch (ClosedChannelException expected) {
                    System.out.println("SendPhoto: close-sensitive stream already closed at execute");
                }
            }
            check(queue.isEmpty());
        }
        verify(files,times(2)).deleteFile(any());
        check(receiver.consume(payload.toString(),null));
        check(queue.remove().getMessage() == null);
        var fallback = (SendMessage) capture(sender,queue.remove());
        check(fallback.getText().equals(html) && fallback.getReplyMarkup() == null && queue.isEmpty());
        System.out.println("Missing photo: null photo request and one text fallback in queue (expected legacy error)");
        payload.remove("image");
        check(receiver.consume(payload.toString(),null));
        var text = (SendMessage) capture(sender,queue.remove());
        check(html.equals(text.getText()) && "html".equals(text.getParseMode()));
        check(text.getReplyMarkup() == null && queue.isEmpty());
        System.out.println("SendMessage: HTML equal, button absent. No network client created.");
    }
}
