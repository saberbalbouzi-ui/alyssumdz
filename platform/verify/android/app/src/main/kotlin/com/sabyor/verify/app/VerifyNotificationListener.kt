package com.sabyor.verify.app

import android.app.Notification
import android.content.ComponentName
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.sabyor.verify.core.EventFactory
import com.sabyor.verify.core.FilterResult
import com.sabyor.verify.core.NotificationInput

/**
 * يستقبل كل الإشعارات من النظام (هذا طبيعة الخدمة) لكنه يتجاهل فوراً كل ما لا يمر عبر البوابة الثلاثية:
 * حزمة رسائل ← مرسل يطابق الأنماط ← نص إيداع بمبلغ. لا يُسجَّل ولا يُخزَّن ولا يُرسَل أي شيء سوى
 * (amount_minor, sms_at, eid). لا نداءات log إطلاقاً في هذه الفئة عمداً.
 */
class VerifyNotificationListener : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        try { handle(sbn) } catch (e: Exception) { /* لا نكشف شيئاً ولا نُسقط الخدمة */ }
    }

    private fun handle(sbn: StatusBarNotification?) {
        if (sbn == null) return
        val store = Graph.store(this)
        if (!store.isPaired || !store.consent) return
        val filter = Graph.filter(this)
        if (!filter.isMessagingPackage(sbn.packageName)) return           // رفض مبكر قبل لمس المحتوى
        val n = sbn.notification ?: return
        if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return       // ملخّصات المجموعات تكرّر النص
        val extras = n.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()

        var amount: Long? = null
        for (text in candidateTexts(extras)) {
            val r = filter.evaluate(NotificationInput(sbn.packageName, title, text))
            if (r is FilterResult.Credit) { amount = r.amountMinor; break }
        }
        val a = amount ?: return

        // Notification.when ثابت عبر إعادة النشر (وقت الرسالة)؛ postTime احتياطي.
        val at = if (n.`when` > 0) n.`when` else sbn.postTime
        val event = EventFactory.create(sbn.key, at, a)
        if (Graph.queue(this).enqueue(event, System.currentTimeMillis())) Scheduler.enqueueSend(applicationContext)
    }

    @Suppress("DEPRECATION")
    private fun candidateTexts(extras: android.os.Bundle): List<String> {
        val out = ArrayList<String>(3)
        extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.let(out::add)
        extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.let(out::add)
        // MessagingStyle: آخر رسالة فقط
        val msgs = extras.getParcelableArray("android.messages")
        if (msgs != null && msgs.isNotEmpty()) {
            (msgs.last() as? android.os.Bundle)?.getCharSequence("text")?.toString()?.let(out::add)
        }
        return out
    }

    override fun onListenerDisconnected() {
        // يعيد الربط تلقائياً إن أنهاه النظام (ما لم يسحب المستخدم الإذن).
        try { requestRebind(ComponentName(this, VerifyNotificationListener::class.java)) } catch (e: Exception) { }
    }
}
