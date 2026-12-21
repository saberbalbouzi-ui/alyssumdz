package com.sabyor.verify.app

import android.content.Context
import com.sabyor.verify.BuildConfig
import com.sabyor.verify.core.Json
import org.json.JSONObject
import java.util.concurrent.TimeUnit

/** منطق الإرسال/النبض/الإعداد المشترك بين العمّال. يعيد true إن كان يجب إعادة المحاولة لاحقاً. */
object EventSender {
    const val MAX_ATTEMPTS = 5
    private const val BATCH = 50
    private val MAX_AGE_MS = TimeUnit.DAYS.toMillis(7)
    private val CONFIG_TTL_MS = TimeUnit.HOURS.toMillis(6)

    /** يفرغ الطابور على دفعات. true = انقطاع عابر ⇒ retry. */
    fun flush(ctx: Context): Boolean {
        val store = Graph.store(ctx)
        if (!store.isPaired) return false
        val q = Graph.queue(ctx)
        val api = Graph.api(ctx)
        val dropped = q.dropOlderThan(System.currentTimeMillis() - MAX_AGE_MS)
        if (dropped > 0) store.addDropped(dropped)
        var rounds = 0
        while (rounds++ < 10) {
            val batch = q.peekBatch(BATCH)
            if (batch.isEmpty()) return false
            val eids = batch.map { it.event.eid }
            when (val r = api.postEvents(Json.eventsBody(batch.map { it.event }))) {
                is ApiResult.Ok -> { q.markDelivered(eids); store.addSent(eids.size) }
                is ApiResult.Revoked -> { onRevoked(ctx); return false }
                is ApiResult.Rejected -> { store.addDropped(q.markFailed(eids, MAX_ATTEMPTS)) }
                is ApiResult.Transient -> return true
            }
        }
        return q.size() > 0
    }

    /** نبضة + تحديث الإعداد عند انتهاء صلاحيته. true = retry. */
    fun heartbeat(ctx: Context): Boolean {
        val store = Graph.store(ctx)
        if (!store.isPaired) return false
        val api = Graph.api(ctx)
        if (System.currentTimeMillis() - store.configFetchedAtMs > CONFIG_TTL_MS) refreshConfig(ctx)
        if (!store.isPaired) return false
        return when (api.heartbeat(BuildConfig.VERSION_NAME)) {
            is ApiResult.Ok -> { store.lastHeartbeatAtMs = System.currentTimeMillis(); false }
            is ApiResult.Revoked -> { onRevoked(ctx); false }
            is ApiResult.Rejected -> false
            is ApiResult.Transient -> true
        }
    }

    fun refreshConfig(ctx: Context) {
        val store = Graph.store(ctx)
        when (val r = Graph.api(ctx).config()) {
            is ApiResult.Ok -> try {
                val o = JSONObject(r.body)
                val patterns = o.optJSONArray("sender_patterns")?.let { a -> (0 until a.length()).map { a.optString(it) } }.orEmpty()
                    .filter { it.isNotBlank() }
                val hints = o.optJSONArray("body_hints")?.let { a -> (0 until a.length()).map { a.optString(it) } }.orEmpty()
                    .filter { it.isNotBlank() }
                if (patterns.isNotEmpty()) store.saveConfig(patterns, hints)
                store.minAppVersion = o.optString("min_app_version", "0").toIntOrNull() ?: 0
            } catch (e: Exception) { /* نبقي المخزَّن/الافتراضي */ }
            is ApiResult.Revoked -> onRevoked(ctx)
            else -> {}
        }
    }

    fun onRevoked(ctx: Context) {
        Graph.wipeAll(ctx)
        Graph.store(ctx).revokedNotice = true
    }
}
