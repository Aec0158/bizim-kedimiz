package com.bizimkedimiz.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Ana ekran widget'ı: kedinin adı, tokluğu (saatte 4 puan düşer) ve son bakımdan beri geçen süre. */
public final class CatWidgetProvider extends AppWidgetProvider {
    private static final long HOUR = 3600000L;
    private static final long MINUTE = 60000L;

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context.getApplicationContext(), manager, ids);
    }

    static void render(Context context, AppWidgetManager manager, int[] ids) {
        SharedPreferences prefs = context.getSharedPreferences(CatWidgetBridge.PREFS, Context.MODE_PRIVATE);
        String name = prefs.getString(CatWidgetBridge.NAME, null);
        long now = System.currentTimeMillis();
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.bizim_cat_widget);

        if (name == null) {
            views.setTextViewText(R.id.bizim_widget_name, context.getString(R.string.bizim_cat_widget_label));
            views.setTextViewText(R.id.bizim_widget_state, context.getString(R.string.bizim_cat_widget_empty));
            views.setProgressBar(R.id.bizim_widget_hunger, 100, 0, false);
            views.setTextViewText(R.id.bizim_widget_care, "");
        } else {
            float stored = prefs.getFloat(CatWidgetBridge.HUNGER, 70f);
            long hungerAt = prefs.getLong(CatWidgetBridge.HUNGER_AT, now);
            long lastCare = prefs.getLong(CatWidgetBridge.LAST_CARE_AT, 0L);
            double hours = Math.max(0, now - hungerAt) / (double) HOUR;
            int fullness = (int) Math.round(Math.max(0, Math.min(100, stored - hours * 4)));
            String state = fullness < 25 ? "Karnı acıktı · tokluk %" + fullness
                : fullness < 50 ? "Yakında acıkacak · tokluk %" + fullness
                : "Karnı tok · tokluk %" + fullness;
            views.setTextViewText(R.id.bizim_widget_name, name);
            views.setTextViewText(R.id.bizim_widget_state, state);
            views.setProgressBar(R.id.bizim_widget_hunger, 100, fullness, false);
            views.setTextViewText(R.id.bizim_widget_care, lastCare > 0 ? "Son bakım: " + ago(now - lastCare) : "Henüz bakım kaydı yok");
        }

        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) {
            launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
            PendingIntent open = PendingIntent.getActivity(context, 0, launch,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            views.setOnClickPendingIntent(R.id.bizim_widget_root, open);
        }
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    /** "az önce", "12 dk önce", "3 sa önce", "2 gün önce". */
    static String ago(long elapsed) {
        if (elapsed < MINUTE) return "az önce";
        if (elapsed < HOUR) return (elapsed / MINUTE) + " dk önce";
        if (elapsed < 24 * HOUR) return (elapsed / HOUR) + " sa önce";
        return (elapsed / (24 * HOUR)) + " gün önce";
    }
}
