package com.sabyor.verify.app

import android.content.Context
import androidx.security.crypto.EncryptedFile
import androidx.security.crypto.MasterKey
import com.sabyor.verify.core.QueueStore
import java.io.File
import java.io.IOException
import java.security.GeneralSecurityException

/** لقطة الطابور (حقول مستخرجة فقط) في ملف مشفّر بمفتاح Keystore. */
class EncryptedFileQueueStore(private val ctx: Context, private val key: MasterKey) : QueueStore {
    private val file: File get() = File(ctx.filesDir, "events.q")

    override fun read(): String? {
        if (!file.exists()) return null
        return try {
            val ef = EncryptedFile.Builder(ctx, file, key, EncryptedFile.FileEncryptionScheme.AES256_GCM_HKDF_4KB).build()
            ef.openFileInput().use { it.readBytes().toString(Charsets.UTF_8) }
        } catch (e: GeneralSecurityException) { file.delete(); null }
        catch (e: IOException) { file.delete(); null }
    }

    override fun write(snapshot: String) {
        try {
            // EncryptedFile يرفض الكتابة فوق ملف موجود
            if (file.exists()) file.delete()
            val ef = EncryptedFile.Builder(ctx, file, key, EncryptedFile.FileEncryptionScheme.AES256_GCM_HKDF_4KB).build()
            ef.openFileOutput().use { it.write(snapshot.toByteArray(Charsets.UTF_8)) }
        } catch (e: GeneralSecurityException) { /* يبقى الطابور في الذاكرة */ }
        catch (e: IOException) { /* idem */ }
    }

    override fun delete() { file.delete() }
}
