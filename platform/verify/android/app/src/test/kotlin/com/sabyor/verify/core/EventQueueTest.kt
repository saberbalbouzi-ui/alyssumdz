package com.sabyor.verify.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EventQueueTest {
    private fun ev(i: Int) = SmsEvent("e$i", 100L * i, 1000L * i)

    @Test fun dedupesByEid() {
        val q = InMemoryEventQueue()
        assertTrue(q.enqueue(ev(1), 0))
        assertFalse(q.enqueue(ev(1), 1))
        assertEquals(1, q.size())
    }

    @Test fun deliveredRemoved() {
        val q = InMemoryEventQueue()
        q.enqueue(ev(1), 0); q.enqueue(ev(2), 0)
        q.markDelivered(listOf("e1"))
        assertEquals(listOf("e2"), q.peekBatch(10).map { it.event.eid })
    }

    @Test fun poisonDroppedAfterMaxAttempts() {
        val q = InMemoryEventQueue()
        q.enqueue(ev(1), 0)
        assertEquals(0, q.markFailed(listOf("e1"), 3))
        assertEquals(0, q.markFailed(listOf("e1"), 3))
        assertEquals(1, q.markFailed(listOf("e1"), 3))
        assertEquals(0, q.size())
    }

    @Test fun capacityDropsOldest() {
        val q = InMemoryEventQueue(2)
        q.enqueue(ev(1), 0); q.enqueue(ev(2), 0); q.enqueue(ev(3), 0)
        assertEquals(listOf("e2", "e3"), q.peekBatch(10).map { it.event.eid })
    }

    @Test fun dropOlderThan() {
        val q = InMemoryEventQueue()
        q.enqueue(ev(1), 100); q.enqueue(ev(2), 900)
        assertEquals(1, q.dropOlderThan(500))
        assertEquals(listOf("e2"), q.peekBatch(10).map { it.event.eid })
    }

    private class MemStore : QueueStore {
        var data: String? = null
        var deleted = false
        override fun read() = data
        override fun write(snapshot: String) { data = snapshot }
        override fun delete() { data = null; deleted = true }
    }

    @Test fun persistsOnlyExtractedFieldsAndReloads() {
        val s = MemStore()
        val q = SnapshotEventQueue(s)
        q.enqueue(ev(1), 42)
        q.markFailed(listOf("e1"), 5)
        assertEquals("e1,100,1000,1,42", s.data)
        val q2 = SnapshotEventQueue(s)
        assertEquals(1, q2.peekBatch(5)[0].attempts)
        q2.clear()
        assertNull(s.data)
        assertTrue(s.deleted)
        assertEquals(0, q2.size())
    }

    @Test fun corruptLinesSkipped() {
        val s = MemStore().also { it.data = "garbage\ne1,100,1000,0,1\ne2,x,1,0,1" }
        assertEquals(1, SnapshotEventQueue(s).size())
    }
}
