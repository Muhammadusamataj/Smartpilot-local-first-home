package com.example.tuyalocalkey.offline;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.DateFormat;
import java.util.Date;
import java.util.regex.Pattern;

/**
 * Read-only home-screen status widget.
 *
 * It never sends a command and never reads or stores device keys. It only
 * issues GETs to the existing local read endpoints: the device list, then one
 * fresh status read per device, exactly like the app's own refresh. A device
 * is shown ON/OFF only from that fresh read; anything else says "no answer".
 * Tapping the widget opens the app, where every command keeps its safety gates.
 */
public class StatusWidgetProvider extends AppWidgetProvider {
    private static final String BASE = "http://127.0.0.1:8000/api/local";
    private static final int LIMIT = 256 * 1024;
    private static final int TIMEOUT_MS = 3000;
    private static final int MAX_DEVICES = 8;
    /** Whole update stays well inside the broadcast's goAsync() allowance. */
    private static final long DEADLINE_MS = 30_000;
    private static final Pattern SWITCH_CODE =
            Pattern.compile("switch|relay|onoff|power", Pattern.CASE_INSENSITIVE);

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) render(context, manager, id, context.getString(R.string.widget_status_initial), "");
        // Keep the receiver alive while the reads run on a background thread.
        final PendingResult pending = goAsync();
        new Thread(() -> {
            try {
                String[] status = readStatus(context);
                for (int id : ids) render(context, manager, id, status[0], status[1]);
            } finally {
                pending.finish();
            }
        }, "smartpilot-widget-status").start();
    }

    private static void render(Context context, AppWidgetManager manager, int id,
                               String status, String footer) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_status);
        views.setTextViewText(R.id.widget_status, status);
        views.setTextViewText(R.id.widget_footer, footer);
        Intent open = new Intent(context, OfflineActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, tap);
        manager.updateAppWidget(id, views);
    }

    /** Returns {lines, footer}. Never throws. */
    private static String[] readStatus(Context context) {
        String time = DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date());
        JSONArray devices;
        try {
            JSONObject list = getJson(BASE + "/devices");
            devices = list == null ? null : list.optJSONArray("devices");
        } catch (Exception error) {
            devices = null;
        }
        if (devices == null) {
            return new String[] {context.getString(R.string.widget_server_down),
                    context.getString(R.string.widget_footer, time)};
        }
        long deadline = System.currentTimeMillis() + DEADLINE_MS;
        StringBuilder lines = new StringBuilder();
        int answered = 0;
        int shown = Math.min(devices.length(), MAX_DEVICES);
        for (int i = 0; i < shown; i++) {
            JSONObject device = devices.optJSONObject(i);
            if (device == null) continue;
            String name = device.optString("name", "?");
            String state = context.getString(R.string.widget_no_answer);
            if (System.currentTimeMillis() < deadline) try {
                JSONObject status = getJson(BASE + "/status?id="
                        + URLEncoder.encode(device.optString("id", ""), "UTF-8"));
                if (status != null && "ok".equals(status.optString("status"))) {
                    answered++;
                    Boolean on = powerOf(device, status.optJSONArray("values"));
                    state = on == null ? context.getString(R.string.widget_online)
                            : on ? "ON" : "OFF";
                }
            } catch (Exception ignored) {
                // Unreachable, timed out or busy: shown honestly as "no answer".
            }
            if (lines.length() > 0) lines.append('\n');
            lines.append(name).append(" · ").append(state);
        }
        if (shown == 0) lines.append(context.getString(R.string.widget_no_devices));
        String footer = context.getString(R.string.widget_footer, time);
        if (shown > 0 && answered == 0) {
            footer = context.getString(R.string.widget_outage) + " · " + footer;
        }
        return new String[] {lines.toString(), footer};
    }

    /** Same switch-DP rule as the app: a boolean switch/relay/power code, else DP 1. */
    private static Boolean powerOf(JSONObject device, JSONArray values) {
        if (values == null) return null;
        String dp = null;
        JSONArray points = device.optJSONArray("points");
        if (points != null) {
            for (int i = 0; i < points.length() && dp == null; i++) {
                JSONObject p = points.optJSONObject(i);
                if (p == null) continue;
                if (p.optString("type").toLowerCase().contains("bool")
                        && SWITCH_CODE.matcher(p.optString("code")).find()) {
                    dp = p.optString("dp");
                }
            }
            for (int i = 0; i < points.length() && dp == null; i++) {
                JSONObject p = points.optJSONObject(i);
                if (p != null && "1".equals(p.optString("dp"))
                        && p.optString("type").toLowerCase().contains("bool")) dp = "1";
            }
        }
        if (dp == null) return null;
        for (int i = 0; i < values.length(); i++) {
            JSONObject v = values.optJSONObject(i);
            if (v == null || !dp.equals(v.optString("dp"))) continue;
            Object value = v.opt("value");
            if (value instanceof Boolean) return (Boolean) value;
            if ("1".equals(String.valueOf(value))) return true;
            if ("0".equals(String.valueOf(value))) return false;
        }
        return null;
    }

    /** One bounded, read-only GET. Returns null on a non-200 reply. */
    private static JSONObject getJson(String api) throws Exception {
        HttpURLConnection connection = null;
        try {
            connection = (HttpURLConnection) new URL(api).openConnection();
            connection.setRequestMethod("GET");
            connection.setConnectTimeout(TIMEOUT_MS);
            connection.setReadTimeout(TIMEOUT_MS);
            if (connection.getResponseCode() != 200) return null;
            return new JSONObject(new String(read(connection.getInputStream()), StandardCharsets.UTF_8));
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static byte[] read(InputStream input) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (out.size() + count > LIMIT) throw new IllegalStateException("response_too_large");
            out.write(buffer, 0, count);
        }
        return out.toByteArray();
    }
}
