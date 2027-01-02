package app.easytrack.personal;

import android.app.Activity;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByDurationResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.InsertRecordsResponse;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.RecordIdFilter;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.ExerciseSessionRecord;
import android.health.connect.datatypes.HydrationRecord;
import android.health.connect.datatypes.Metadata;
import android.health.connect.datatypes.NutritionRecord;
import android.health.connect.datatypes.Record;
import android.health.connect.datatypes.StepsRecord;
import android.health.connect.datatypes.WeightRecord;
import android.health.connect.datatypes.units.Energy;
import android.health.connect.datatypes.units.Mass;
import android.health.connect.datatypes.units.Volume;
import android.os.Build;
import android.os.OutcomeReceiver;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executor;

/**
 * Health Connect: sends what was eaten, water and weight, and reads steps, calories burned, workouts and weight.
 * It's part of Android from version 14. Nothing here is touched on an older phone, where these classes don't exist.
 */
class Health {
    /** Gets what health.js expects, on the main thread. */
    interface Answer { void give(JSONObject answer); }

    private static final String MAY = "android.permission.health.";
    /** What each is called in health.js, and its permission. */
    static final String[][] ASKS = {{"food", MAY + "WRITE_NUTRITION"}, {"water", MAY + "WRITE_HYDRATION"}, {"weight", MAY + "WRITE_WEIGHT"},
            {"steps", MAY + "READ_STEPS"}, {"burned", MAY + "READ_ACTIVE_CALORIES_BURNED"}, {"workouts", MAY + "READ_EXERCISE"}, {"weights", MAY + "READ_WEIGHT"}};

    private final Activity app;
    private final Executor main;

    Health(final Activity app) {
        this.app = app;
        main = new Executor() { public void execute(Runnable task) { app.runOnUiThread(task); } };
    }

    static boolean here() { return Build.VERSION.SDK_INT >= 34; }

    static String[] permissions() {
        String[] all = new String[ASKS.length];
        for (int i = 0; i < all.length; i++) all[i] = ASKS[i][1];
        return all;
    }

    private boolean may(String what) {
        for (String[] ask : ASKS) if (ask[0].equals(what)) return app.checkSelfPermission(ask[1]) == PackageManager.PERMISSION_GRANTED;
        return false;
    }

    /** The names of what's allowed, or null on a phone without Health Connect. */
    JSONArray allowed() {
        if (!here()) return null;
        JSONArray names = new JSONArray();
        for (String[] ask : ASKS) if (may(ask[0])) names.put(ask[0]);
        return names;
    }

    private HealthConnectManager manager() { return app.getSystemService(HealthConnectManager.class); }

    // ---- Sending ----

    /** changes: {id, put: [{key, version, at, ...}], drop: [key]}. Sending the same key again replaces what was there. */
    void send(String changes, final Answer answer) {
        String id = "";
        try {
            JSONObject given = new JSONObject(changes);
            final String batch = id = given.getString("id");
            List<Record> put = new ArrayList<>();
            JSONArray list = given.getJSONArray("put");
            for (int i = 0; i < list.length(); i++) put.add(record(list.getJSONObject(i)));
            final List<RecordIdFilter> drop = new ArrayList<>();
            JSONArray gone = given.getJSONArray("drop");
            for (int i = 0; i < gone.length(); i++) drop.add(RecordIdFilter.fromClientRecordId(kindOf(gone.getString(i)), gone.getString(i)));
            if (put.isEmpty()) { remove(batch, drop, answer); return; }
            manager().insertRecords(put, main, new OutcomeReceiver<InsertRecordsResponse, HealthConnectException>() {
                public void onResult(InsertRecordsResponse done) { remove(batch, drop, answer); }
                public void onError(HealthConnectException error) { sent(batch, error, answer); }
            });
        } catch (JSONException | RuntimeException error) {
            sent(id, error, answer);
        }
    }

    private void remove(final String batch, List<RecordIdFilter> drop, final Answer answer) {
        if (drop.isEmpty()) { sent(batch, null, answer); return; }
        try {
            manager().deleteRecords(drop, main, new OutcomeReceiver<Void, HealthConnectException>() {
                public void onResult(Void done) { sent(batch, null, answer); }
                public void onError(HealthConnectException error) { sent(batch, error, answer); }
            });
        } catch (RuntimeException error) {
            sent(batch, error, answer);
        }
    }

    private void sent(String batch, Exception error, Answer answer) {
        if (error != null) Log.w("easyTrack", "Health Connect didn't take it", error);
        try {
            answer.give(new JSONObject().put("batch", batch).put("failed", error == null ? null : String.valueOf(error.getMessage())));
        } catch (JSONException never) { throw new IllegalStateException(never); }
    }

    private static Class<? extends Record> kindOf(String key) {
        return key.startsWith("food:") ? NutritionRecord.class : key.startsWith("water:") ? HydrationRecord.class : WeightRecord.class;
    }

    static Record record(JSONObject o) throws JSONException {
        String key = o.getString("key");
        Metadata about = new Metadata.Builder().setClientRecordId(key).setClientRecordVersion(o.getLong("version")).setRecordingMethod(Metadata.RECORDING_METHOD_MANUAL_ENTRY).build();
        Instant at = Instant.ofEpochMilli(o.getLong("at"));
        if (key.startsWith("water:")) return new HydrationRecord.Builder(about, Instant.ofEpochMilli(o.getLong("from")), at, Volume.fromLiters(o.getDouble("litres"))).build();
        if (key.startsWith("weight:")) return new WeightRecord.Builder(about, at, Mass.fromGrams(o.getDouble("kg") * 1000)).build();
        NutritionRecord.Builder food = new NutritionRecord.Builder(about, at.minusSeconds(60), at).setMealName(o.getString("name")).setMealType(o.getInt("meal"))
                .setEnergy(Energy.fromCalories(o.getDouble("kcal") * 1000));  // these calories are a thousandth of a kcal
        if (!o.isNull("protein_g")) food.setProtein(Mass.fromGrams(o.getDouble("protein_g")));
        if (!o.isNull("carbs_g")) food.setTotalCarbohydrate(Mass.fromGrams(o.getDouble("carbs_g")));
        if (!o.isNull("fat_g")) food.setTotalFat(Mass.fromGrams(o.getDouble("fat_g")));
        if (!o.isNull("fibre_g")) food.setDietaryFiber(Mass.fromGrams(o.getDouble("fibre_g")));
        if (!o.isNull("sugar_g")) food.setSugar(Mass.fromGrams(o.getDouble("sugar_g")));
        return food.build();
    }

    // ---- Reading ----

    /** wanted: {from: the first midnight, days, weightsFrom}. Gives {days: {day: {steps, burned}}, workouts, weights}, without what isn't allowed. */
    void read(String wanted, Answer answer) {
        try {
            JSONObject given = new JSONObject(wanted);
            new Reading(given.getLong("from"), given.getInt("days"), given.getLong("weightsFrom"), answer).start();
        } catch (JSONException error) { throw new IllegalArgumentException(error); }
    }

    /** Four questions at once. The answer goes out when the last one is back, whether it worked or not. */
    private class Reading {
        final JSONObject days = new JSONObject();
        final JSONArray workouts = new JSONArray(), weights = new JSONArray();
        final long from, weightsFrom;
        final int count;
        final Answer answer;
        int waiting = 4;

        Reading(long from, int count, long weightsFrom, Answer answer) { this.from = from; this.count = count; this.weightsFrom = weightsFrom; this.answer = answer; }

        void start() {
            perDay("steps", StepsRecord.STEPS_COUNT_TOTAL);
            perDay("burned", ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL);
            records("workouts", ExerciseSessionRecord.class, from);
            records("weights", WeightRecord.class, weightsFrom);
        }

        void back(Exception error) {
            if (error != null) Log.w("easyTrack", "Health Connect didn't answer", error);
            if (--waiting > 0) return;
            try { answer.give(new JSONObject().put("days", days).put("workouts", workouts).put("weights", weights)); } catch (JSONException never) { throw new IllegalStateException(never); }
        }

        TimeInstantRangeFilter since(long start) {
            return new TimeInstantRangeFilter.Builder().setStartTime(Instant.ofEpochMilli(start)).setEndTime(Instant.now()).build();
        }

        /** Health Connect adds these up itself, so steps counted by both a phone and a watch aren't counted twice. */
        <T> void perDay(final String what, final AggregationType<T> total) {
            if (!may(what)) { back(null); return; }
            try {
                manager().aggregateGroupByDuration(new AggregateRecordsRequest.Builder<T>(since(from)).addAggregationType(total).build(), Duration.ofDays(1), main,
                        new OutcomeReceiver<List<AggregateRecordsGroupedByDurationResponse<T>>, HealthConnectException>() {
                            public void onResult(List<AggregateRecordsGroupedByDurationResponse<T>> all) {
                                try { for (AggregateRecordsGroupedByDurationResponse<T> one : all) keep(what, one.getStartTime(), one.get(total)); } catch (JSONException never) { throw new IllegalStateException(never); }
                                back(null);
                            }
                            public void onError(HealthConnectException error) { back(error); }
                        });
            } catch (RuntimeException error) { back(error); }
        }

        void keep(String what, Instant start, Object value) throws JSONException {
            if (value == null) return;
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(start.toEpochMilli()));
            if (!days.has(day)) days.put(day, new JSONObject());
            days.getJSONObject(day).put(what, value instanceof Energy ? ((Energy) value).getInCalories() / 1000 : ((Number) value).doubleValue());
        }

        <T extends Record> void records(final String what, Class<T> kind, long start) {
            if (!may(what)) { back(null); return; }
            try {
                manager().readRecords(new ReadRecordsRequestUsingFilters.Builder<T>(kind).setTimeRangeFilter(since(start)).setAscending(false).setPageSize(200).build(), main,
                        new OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException>() {
                            public void onResult(ReadRecordsResponse<T> all) {
                                try { for (T one : all.getRecords()) keep(one); } catch (JSONException never) { throw new IllegalStateException(never); }
                                back(null);
                            }
                            public void onError(HealthConnectException error) { back(error); }
                        });
            } catch (RuntimeException error) { back(error); }
        }

        void keep(Record one) throws JSONException {
            if (one instanceof ExerciseSessionRecord) {
                ExerciseSessionRecord w = (ExerciseSessionRecord) one;
                long start = w.getStartTime().toEpochMilli();
                workouts.put(new JSONObject().put("at", start).put("minutes", Math.max(1, Math.round((w.getEndTime().toEpochMilli() - start) / 60000.0))).put("type", w.getExerciseType())
                        .put("title", w.getTitle() == null ? "" : w.getTitle().toString()));
            } else if (one instanceof WeightRecord && !app.getPackageName().equals(one.getMetadata().getDataOrigin().getPackageName())) {  // not the ones from here
                weights.put(new JSONObject().put("at", ((WeightRecord) one).getTime().toEpochMilli()).put("kg", ((WeightRecord) one).getWeight().getInGrams() / 1000));
            }
        }
    }
}
