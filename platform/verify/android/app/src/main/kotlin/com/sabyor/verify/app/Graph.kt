package com.sabyor.verify.app

import android.content.Context
import com.sabyor.verify.core.EventQueue
import com.sabyor.verify.core.NotificationFilter
import com.sabyor.verify.core.SnapshotEventQueue

/** تجميع بسيط للمكوّنات (بدون إطار حقن). كل شيء يُنشأ كسولاً من applicationContext. */
object Graph {
    @Volatile private var store: SecureStore? = null
    @Volatile private var queue: EventQueue? = null
    @Volatile private var api: ApiClient? = null

    fun store(ctx: Context): SecureStore = store ?: synchronized(this) {
        store ?: SecureStore(ctx.applicationContext).also { store = it }
    }

    fun queue(ctx: Context): EventQueue = queue ?: synchronized(this) {
        queue ?: SnapshotEventQueue(EncryptedFileQueueStore(ctx.applicationContext, store(ctx).masterKey())).also { queue = it }
    }

    fun api(ctx: Context): ApiClient = api ?: synchronized(this) {
        api ?: ApiClient(store(ctx)).also { api = it }
    }

    fun filter(ctx: Context): NotificationFilter =
        NotificationFilter(store(ctx).filterConfig(), ctx.packageName)

    /** يمسح كل شيء محلياً: أسرار، إعدادات، عدّادات، طابور؛ ويلغي المهام المجدولة. */
    @Synchronized
    fun wipeAll(ctx: Context) {
        val app = ctx.applicationContext
        queue(app).clear()
        store(app).wipe()
        Scheduler.cancelAll(app)
        queue = null
    }
}
