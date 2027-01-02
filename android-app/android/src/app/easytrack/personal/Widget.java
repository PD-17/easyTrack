package app.easytrack.personal;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** The two home screen widgets. The app hands over its daily totals, and the sums here start again each day and month. */
public abstract class Widget extends AppWidgetProvider {
    static final String OPEN = "open";
    /** A day runs until 4 AM, as in the app. */
    private static final long DAY_ENDS = 4 * 3600000L;

    /** What was spent today, and what's left this month. */
    public static class Money extends Widget { }

    /** What was eaten today, and what's left of the goal. */
    public static class Calories extends Widget { }

    private static SharedPreferences kept(Context context) {
        return context.getSharedPreferences("widgets", Context.MODE_PRIVATE);
    }

    /** Saves what the app says and redraws every widget. See widgetData in app.js for what's in it. */
    static void keep(Context context, String shown) {
        if (shown.equals(kept(context).getString("shown", ""))) return;
        kept(context).edit().putString("shown", shown).apply();
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (Class<?> kind : new Class<?>[] {Money.class, Calories.class})
            for (int id : manager.getAppWidgetIds(new ComponentName(context, kind))) draw(context, manager, id, kind == Money.class);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) draw(context, manager, id, this instanceof Money);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        draw(context, manager, id, this instanceof Money);
    }

    private static void draw(Context context, AppWidgetManager manager, int id, boolean money) {
        Bundle size = manager.getAppWidgetOptions(id);
        manager.updateAppWidget(id, views(context, kept(context).getString("shown", ""), money, System.currentTimeMillis() - DAY_ENDS,
                size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH), size.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT),
                size.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)));
    }

    /** One widget. Width and heights are in dp, and 0 when the phone doesn't say. A phone held upright uses the least width and the most height. */
    static RemoteViews views(Context context, String shown, boolean money, long now, int wide, int low, int tall) {
        boolean narrow = wide > 0 && wide < 150, small = tall > 0 && Math.max(low, tall) < 130, chart = wide >= 250;
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget);
        views.setOnClickPendingIntent(android.R.id.background, open(context, money ? "money" : "food"));
        views.setOnClickPendingIntent(R.id.speak, open(context, "speak"));
        int colour = money ? 0xff62c6ee : 0xffffb82e;  // blue for money, yellow for food, as in the app
        views.setTextColor(R.id.number, colour);
        views.setTextViewText(R.id.label, narrow ? money ? "Spent" : "Eaten" : money ? "Spent today" : "Calories today");
        JSONObject days = null, all = null;
        try {
            all = new JSONObject(shown);
            days = all.optJSONObject(money ? "paid" : "kcal");
        } catch (JSONException nothing) { /* the app hasn't been opened since the widgets came */ }
        if (days == null) {
            views.setTextViewText(R.id.number, "–");
            views.setTextViewTextSize(R.id.number, TypedValue.COMPLEX_UNIT_DIP, small ? 20 : 34);
            views.setTextViewText(R.id.note, all == null ? "Open easyTrack once" : "Off in Settings");
            return views;
        }
        double today = days.optDouble(day(now, 0), 0), goal = all.optDouble(money ? "budget" : "goal", 0), used = today;
        String month = "";
        if (money) {
            used = 0;
            for (int back = 0; back < Calendar.getInstance().getActualMaximum(Calendar.DAY_OF_MONTH); back++)
                if (day(now, back).startsWith(day(now, 0).substring(0, 7))) used += days.optDouble(day(now, back), 0);
            if (!narrow) month = " in " + new SimpleDateFormat("MMMM", Locale.ENGLISH).format(new Date(now));
        }
        String number = show(today, money);
        boolean over = goal > 0 && used > goal;
        views.setTextViewText(R.id.number, number);
        // The number gets smaller where it wouldn't fit: digits are a bit over half as wide as they're tall
        int room = (wide == 0 ? 110 : chart ? (wide - 18) / 2 : wide) - 28;
        views.setTextViewTextSize(R.id.number, TypedValue.COMPLEX_UNIT_DIP, Math.max(18, Math.min(small ? 20 : 34, room / (0.58f * number.length()))));
        views.setTextViewText(R.id.note, goal > 0 ? show(Math.abs(goal - used), money) + (over ? " over" : " left") + month
                : money ? show(used, true) + month : show(all.optJSONObject("protein") == null ? 0 : all.optJSONObject("protein").optDouble(day(now, 0), 0), false) + " g protein");
        views.setViewVisibility(R.id.used, goal > 0 && !over && !small ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.over, over && !small ? View.VISIBLE : View.GONE);
        if (goal > 0) views.setProgressBar(R.id.used, 1000, (int) Math.min(1000, 1000 * used / goal), false);
        views.setViewVisibility(R.id.chart, chart ? View.VISIBLE : View.GONE);
        if (chart) views.setImageViewBitmap(R.id.chart, week(context, colour, days, now, (wide - 46) / 2, Math.max(60, Math.max(low, tall) - 28)));
        return views;
    }

    private static PendingIntent open(Context context, String what) {
        Intent intent = new Intent(context, MainActivity.class).setAction(what).putExtra(OPEN, what).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Calendar before(long now, int days) {
        Calendar day = Calendar.getInstance();
        day.setTimeInMillis(now);
        day.add(Calendar.DAY_OF_MONTH, -days);
        return day;
    }

    /** A day as the app writes it: 2027-01-31. */
    private static String day(long now, int before) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).format(before(now, before).getTime());
    }

    private static String show(double value, boolean money) {
        return (money ? "₹" : "") + String.valueOf(Math.round(value)).replaceAll("(\\d)(?=(\\d\\d)+\\d$)", "$1,");  // 1,23,456
    }

    /** Seven bars, today's in the widget's colour, with the first letter of each day under them. */
    private static Bitmap week(Context context, int colour, JSONObject days, long now, int width, int height) {
        float dp = context.getResources().getDisplayMetrics().density, gap = 5 * dp, bar = (width * dp - 6 * gap) / 7, base = height * dp - 20 * dp, most = 1;
        Bitmap picture = Bitmap.createBitmap(Math.round(width * dp), Math.round(height * dp), Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(picture);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTextSize(12 * dp);
        for (int n = 0; n < 7; n++) most = Math.max(most, (float) days.optDouble(day(now, n), 0));
        for (int n = 0; n < 7; n++) {
            float left = (6 - n) * (bar + gap), top = base - Math.max(3 * dp, (float) days.optDouble(day(now, n), 0) / most * base);
            paint.setColor(n == 0 ? colour : 0xff34323a);
            canvas.save();
            canvas.clipRect(left, top, left + bar, base);
            canvas.drawRoundRect(left, top, left + bar, base + 8 * dp, 4 * dp, 4 * dp, paint);
            canvas.restore();
            paint.setColor(n == 0 ? 0xffffffff : 0xffb0adb5);
            paint.setTypeface(n == 0 ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
            canvas.drawText(new SimpleDateFormat("EEEE", Locale.ENGLISH).format(before(now, n).getTime()).substring(0, 1), left + bar / 2, height * dp - 4 * dp, paint);
        }
        return picture;
    }
}
