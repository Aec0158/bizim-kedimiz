package com.bizimkedimiz.widget;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

/**
 * Unity tarafından çağrılır (HomeWidget.cs). Yalnız kedinin adı, tokluk ve son bakım zamanı saklanır;
 * hesap, e-posta, oda kodu veya mesaj bu cihaz deposuna yazılmaz.
 */
public final class CatWidgetBridge {
    static final String PREFS = "bizim_cat_widget";
    static final String NAME = "name";
    static final String HUNGER = "hunger";
    static final String HUNGER_AT = "hungerAt";
    static final String LAST_CARE_AT = "lastCareAt";
    static final String OBSERVED_AT = "observedAt";

    private CatWidgetBridge() {}

    public static void update(Context context, String name, float hunger, long hungerAt, long lastCareAt, long observedAt) {
        Context app = context.getApplicationContext();
        SharedPreferences.Editor editor = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        editor.putString(NAME, name);
        editor.putFloat(HUNGER, hunger);
        editor.putLong(HUNGER_AT, hungerAt);
        editor.putLong(LAST_CARE_AT, lastCareAt);
        editor.putLong(OBSERVED_AT, observedAt);
        editor.apply();
        refresh(app);
    }

    /** Hesap silinince ya da çıkışta widget'ı boş haline döndürür. */
    public static void clear(Context context) {
        Context app = context.getApplicationContext();
        app.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply();
        refresh(app);
    }

    static void refresh(Context app) {
        AppWidgetManager manager = AppWidgetManager.getInstance(app);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(app, CatWidgetProvider.class));
        if (ids != null && ids.length > 0) CatWidgetProvider.render(app, manager, ids);
    }
}
