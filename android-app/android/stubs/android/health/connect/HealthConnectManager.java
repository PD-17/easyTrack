package android.health.connect;

import android.health.connect.datatypes.Record;
import android.os.OutcomeReceiver;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Executor;

public class HealthConnectManager {
    public void insertRecords(List<Record> records, Executor on, OutcomeReceiver<InsertRecordsResponse, HealthConnectException> back) { }
    public void deleteRecords(List<RecordIdFilter> ids, Executor on, OutcomeReceiver<Void, HealthConnectException> back) { }
    public <T> void aggregateGroupByDuration(AggregateRecordsRequest<T> what, Duration each, Executor on, OutcomeReceiver<List<AggregateRecordsGroupedByDurationResponse<T>>, HealthConnectException> back) { }
    public <T extends Record> void readRecords(ReadRecordsRequest<T> what, Executor on, OutcomeReceiver<ReadRecordsResponse<T>, HealthConnectException> back) { }
}
