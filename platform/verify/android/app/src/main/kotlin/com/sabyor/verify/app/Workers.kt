package com.sabyor.verify.app

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

class SendEventsWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result = if (EventSender.flush(applicationContext)) Result.retry() else Result.success()
}

class HeartbeatWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        val retryHb = EventSender.heartbeat(applicationContext)
        val retryFlush = EventSender.flush(applicationContext) // شبكة أمان لأي أحداث عالقة
        return if (retryHb || retryFlush) Result.retry() else Result.success()
    }
}

object Scheduler {
    private const val SEND = "verify-send"
    private const val HB_ONCE = "verify-hb-once"
    private const val HB_PERIODIC = "verify-hb-periodic"
    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun enqueueSend(ctx: Context) {
        val req = OneTimeWorkRequestBuilder<SendEventsWorker>()
            .setConstraints(online)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(ctx).enqueueUniqueWork(SEND, ExistingWorkPolicy.APPEND_OR_REPLACE, req)
    }

    fun enqueueHeartbeatNow(ctx: Context) {
        val req = OneTimeWorkRequestBuilder<HeartbeatWorker>()
            .setConstraints(online)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(ctx).enqueueUniqueWork(HB_ONCE, ExistingWorkPolicy.REPLACE, req)
    }

    fun ensurePeriodicHeartbeat(ctx: Context) {
        val req = PeriodicWorkRequestBuilder<HeartbeatWorker>(15, TimeUnit.MINUTES)
            .setConstraints(online)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(HB_PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    fun cancelAll(ctx: Context) {
        val wm = WorkManager.getInstance(ctx)
        wm.cancelUniqueWork(SEND); wm.cancelUniqueWork(HB_ONCE); wm.cancelUniqueWork(HB_PERIODIC)
    }
}
