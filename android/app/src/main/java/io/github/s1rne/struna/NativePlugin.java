package io.github.s1rne.struna;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.provider.Settings;
import android.net.Uri;
import android.os.Environment;
import android.provider.MediaStore;
import android.view.HapticFeedbackConstants;
import android.view.View;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

// Нативные мелочи: отклик касания и сохранение роликов в галерею.
@CapacitorPlugin(name = "Native")
public class NativePlugin extends Plugin {

    // Системный отклик касания, как у клавиатуры: четкий и работает в беззвучном режиме.
    @PluginMethod
    public void haptic(PluginCall call) {
        String kind = call.getString("kind", "pluck");
        int effect = "mode".equals(kind) ? HapticFeedbackConstants.CONFIRM : "snap".equals(kind) ? HapticFeedbackConstants.TEXT_HANDLE_MOVE : HapticFeedbackConstants.CLOCK_TICK;
        View view = getBridge().getWebView();
        view.post(() -> view.performHapticFeedback(effect));
        call.resolve();
    }

    // Экран разрешений приложения: туда ведет кнопка, если доступ к камере запрещен навсегда.
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    // Ролик в галерею, альбом Movies/Struna. С Android 10 разрешение для этого не нужно.

    @PluginMethod
    public void saveVideo(PluginCall call) {
        String path = call.getString("path");
        String name = call.getString("name", "struna.mp4");
        String mime = call.getString("mime", "video/mp4");
        if (path == null) {
            call.reject("Нет пути к файлу");
            return;
        }
        File src = new File(Uri.parse(path).getPath());
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Video.Media.DISPLAY_NAME, name);
        values.put(MediaStore.Video.Media.MIME_TYPE, mime);
        values.put(MediaStore.Video.Media.RELATIVE_PATH, Environment.DIRECTORY_MOVIES + "/Struna");
        values.put(MediaStore.Video.Media.IS_PENDING, 1);
        Uri item = resolver.insert(MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (item == null) {
            call.reject("Галерея недоступна");
            return;
        }
        try (InputStream in = new FileInputStream(src); OutputStream out = resolver.openOutputStream(item)) {
            byte[] buf = new byte[1 << 16];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        } catch (Exception e) {
            resolver.delete(item, null, null);
            call.reject("Не удалось записать ролик", e);
            return;
        }
        values.clear();
        values.put(MediaStore.Video.Media.IS_PENDING, 0);
        resolver.update(item, values, null, null);
        src.delete();
        JSObject ret = new JSObject();
        ret.put("uri", item.toString());
        call.resolve(ret);
    }
}
