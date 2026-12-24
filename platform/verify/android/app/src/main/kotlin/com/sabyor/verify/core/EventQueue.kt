package com.sabyor.verify.core

/** عنصر في الطابور: الحقول المستخرجة فقط + عدّاد المحاولات الفاشلة. */
data class QueuedEvent(val event: SmsEvent, val attempts: Int, val enqueuedAt: Long)

interface EventQueue {
    /** يضيف الحدث؛ false إن كان eid موجوداً أصلاً (إزالة تكرار). */
    fun enqueue(event: SmsEvent, nowMs: Long): Boolean
    fun peekBatch(max: Int): List<QueuedEvent>
    fun markDelivered(eids: Collection<String>)
    /** يزيد المحاولات؛ يحذف ما تجاوز maxAttempts ويعيد عدد المحذوف (poison). */
    fun markFailed(eids: Collection<String>, maxAttempts: Int): Int
    /** يحذف الأقدم من cutoffMs ويعيد العدد. */
    fun dropOlderThan(cutoffMs: Long): Int
    fun size(): Int
    fun clear()
}

/** مخزن نصي للقطة الطابور (على Android: ملف مشفَّر). */
interface QueueStore {
    fun read(): String?
    fun write(snapshot: String)
    fun delete()
}

/**
 * طابور صغير بسقف سعة (الأقدم يُسقَط عند الامتلاء). السطر: eid,amountMinor,smsAt,attempts,enqueuedAt.
 * بلا store ⇒ طابور في الذاكرة فقط (للاختبارات).
 */
class SnapshotEventQueue(
    private val store: QueueStore? = null,
    private val capacity: Int = 200,
) : EventQueue {
    private val items = ArrayList<QueuedEvent>()

    init {
        store?.read()?.let { items.addAll(decode(it)) }
    }

    @Synchronized
    override fun enqueue(event: SmsEvent, nowMs: Long): Boolean {
        if (items.any { it.event.eid == event.eid }) return false
        items.add(QueuedEvent(event, 0, nowMs))
        while (items.size > capacity) items.removeAt(0)
        persist()
        return true
    }

    @Synchronized
    override fun peekBatch(max: Int): List<QueuedEvent> = items.take(max)

    @Synchronized
    override fun markDelivered(eids: Collection<String>) {
        val set = eids.toSet()
        if (items.removeAll { it.event.eid in set }) persist()
    }

    @Synchronized
    override fun markFailed(eids: Collection<String>, maxAttempts: Int): Int {
        val set = eids.toSet()
        var dropped = 0
        val it = items.listIterator()
        while (it.hasNext()) {
            val q = it.next()
            if (q.event.eid !in set) continue
            val next = q.copy(attempts = q.attempts + 1)
            if (next.attempts >= maxAttempts) { it.remove(); dropped++ } else it.set(next)
        }
        persist()
        return dropped
    }

    @Synchronized
    override fun dropOlderThan(cutoffMs: Long): Int {
        val before = items.size
        items.removeAll { it.enqueuedAt < cutoffMs }
        val n = before - items.size
        if (n > 0) persist()
        return n
    }

    @Synchronized
    override fun size(): Int = items.size

    @Synchronized
    override fun clear() {
        items.clear()
        store?.delete()
    }

    private fun persist() { store?.write(encode(items)) }

    companion object {
        fun encode(list: List<QueuedEvent>): String = list.joinToString("\n") {
            "${it.event.eid},${it.event.amountMinor},${it.event.smsAt},${it.attempts},${it.enqueuedAt}"
        }

        fun decode(s: String): List<QueuedEvent> = s.lines().mapNotNull { line ->
            val p = line.split(',')
            if (p.size != 5) return@mapNotNull null
            try {
                QueuedEvent(SmsEvent(p[0], p[1].toLong(), p[2].toLong()), p[3].toInt(), p[4].toLong())
            } catch (e: NumberFormatException) { null }
        }
    }
}

/** طابور الذاكرة (للاختبارات). */
class InMemoryEventQueue(capacity: Int = 200) : EventQueue by SnapshotEventQueue(null, capacity)
