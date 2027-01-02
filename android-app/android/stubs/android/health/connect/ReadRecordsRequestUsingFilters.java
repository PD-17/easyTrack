package android.health.connect;

import android.health.connect.datatypes.Record;

public final class ReadRecordsRequestUsingFilters<T extends Record> extends ReadRecordsRequest<T> { public static final class Builder<T extends Record> { public Builder(Class<T> kind) { } public Builder<T> setTimeRangeFilter(TimeRangeFilter when) { return null; } public Builder<T> setPageSize(int n) { return null; } public Builder<T> setAscending(boolean yes) { return null; } public ReadRecordsRequestUsingFilters<T> build() { return null; } } }
