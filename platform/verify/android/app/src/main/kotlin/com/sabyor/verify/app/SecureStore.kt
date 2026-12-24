package com.sabyor.verify.app

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.sabyor.verify.core.FilterConfig
import java.io.IOException
import java.security.GeneralSecurityException

/**
 * كل الحالة الحساسة (device_id, secret, الموافقة، الإعداد، العدّادات) في EncryptedSharedPreferences
 * بمفتاح رئيسي داخل Android Keystore. لا SharedPreferences عادية ولا أي سجل (log) لهذه القيم.
 */
class SecureStore(private val ctx: Context) {

    private val master: MasterKey = MasterKey.Builder(ctx)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    fun masterKey(): MasterKey = master

    private val prefs: SharedPreferences by lazy { openPrefs() }

    private fun openPrefs(): SharedPreferences {
        return try {
            create()
        } catch (e: GeneralSecurityException) {
            // مفتاح تالف/مفقود (استعادة جهاز، مسح Keystore): نبدأ نظيفاً — الجهاز يظهر «غير مرتبط».
            ctx.deleteSharedPreferences(FILE); create()
        } catch (e: IOException) {
            ctx.deleteSharedPreferences(FILE); create()
        }
    }

    private fun create(): SharedPreferences = EncryptedSharedPreferences.create(
        ctx, FILE, master,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    val isPaired: Boolean get() = !deviceId.isNullOrEmpty() && !secret.isNullOrEmpty()
    val deviceId: String? get() = prefs.getString(K_DEVICE_ID, null)
    val secret: String? get() = prefs.getString(K_SECRET, null)

    fun savePairing(deviceId: String, secret: String) {
        prefs.edit().putString(K_DEVICE_ID, deviceId).putString(K_SECRET, secret).apply()
    }

    var consent: Boolean
        get() = prefs.getBoolean(K_CONSENT, false)
        set(v) { prefs.edit().putBoolean(K_CONSENT, v).apply() }

    var lastHeartbeatAtMs: Long
        get() = prefs.getLong(K_HB, 0L)
        set(v) { prefs.edit().putLong(K_HB, v).apply() }

    var configFetchedAtMs: Long
        get() = prefs.getLong(K_CFG_AT, 0L)
        set(v) { prefs.edit().putLong(K_CFG_AT, v).apply() }

    var minAppVersion: Int
        get() = prefs.getInt(K_MIN_VER, 0)
        set(v) { prefs.edit().putInt(K_MIN_VER, v).apply() }

    var sentCount: Long
        get() = prefs.getLong(K_SENT, 0L)
        private set(v) { prefs.edit().putLong(K_SENT, v).apply() }

    var droppedCount: Long
        get() = prefs.getLong(K_DROPPED, 0L)
        private set(v) { prefs.edit().putLong(K_DROPPED, v).apply() }

    /** يُضبط عند إلغاء الربط من الخادم ليُعرض تنبيه في الشاشة مرة واحدة. */
    var revokedNotice: Boolean
        get() = prefs.getBoolean(K_REVOKED, false)
        set(v) { prefs.edit().putBoolean(K_REVOKED, v).apply() }

    @Synchronized fun addSent(n: Int) { sentCount += n }
    @Synchronized fun addDropped(n: Int) { droppedCount += n }

    fun saveConfig(senderPatterns: List<String>, bodyHints: List<String>) {
        prefs.edit()
            .putString(K_PATTERNS, senderPatterns.joinToString("\n"))
            .putString(K_HINTS, bodyHints.joinToString("\n"))
            .putLong(K_CFG_AT, System.currentTimeMillis())
            .apply()
    }

    /** إعداد الخادم المخزَّن، وإلا الافتراضي المتحفّظ المضمَّن. */
    fun filterConfig(): FilterConfig {
        val p = prefs.getString(K_PATTERNS, null)?.lines()?.filter { it.isNotBlank() }.orEmpty()
        val h = prefs.getString(K_HINTS, null)?.lines()?.filter { it.isNotBlank() }.orEmpty()
        return if (p.isEmpty()) FilterConfig.DEFAULT.copy(bodyHints = h) else FilterConfig(p, h)
    }

    fun wipe() {
        prefs.edit().clear().commit()
    }

    private companion object {
        const val FILE = "verify_secure"
        const val K_DEVICE_ID = "device_id"
        const val K_SECRET = "secret"
        const val K_CONSENT = "consent"
        const val K_HB = "last_heartbeat_ms"
        const val K_CFG_AT = "config_at_ms"
        const val K_MIN_VER = "min_app_version"
        const val K_SENT = "sent_count"
        const val K_DROPPED = "dropped_count"
        const val K_REVOKED = "revoked_notice"
        const val K_PATTERNS = "sender_patterns"
        const val K_HINTS = "body_hints"
    }
}
