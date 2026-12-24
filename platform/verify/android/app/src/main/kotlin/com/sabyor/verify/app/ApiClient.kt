package com.sabyor.verify.app

import com.sabyor.verify.BuildConfig
import com.sabyor.verify.core.Json
import com.sabyor.verify.core.RequestSigner
import okhttp3.ConnectionSpec
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

sealed class ApiResult {
    class Ok(val body: String) : ApiResult()
    /** 401/403 برمز device_revoked: الجهاز أُلغي من الخادم. */
    object Revoked : ApiResult()
    /** رفض نهائي للطلب (4xx غير مصادقة): يُحتسب كمحاولة فاشلة للحدث. */
    class Rejected(val http: Int, val code: String?, val message: String?) : ApiResult()
    /** شبكة/5xx/429/مصادقة عابرة (انحراف ساعة): أعد المحاولة لاحقاً بلا احتساب. */
    object Transient : ApiResult()
}

/** عميل HTTPS فقط (شهادات مُتحقَّق منها). لا تسجيل لأي جسم أو ترويسة. */
class ApiClient(private val store: SecureStore, baseUrl: String = BuildConfig.API_BASE_URL) {

    private val base = baseUrl.trimEnd('/')
    val isHttps: Boolean = base.startsWith("https://")

    private val http: OkHttpClient = OkHttpClient.Builder()
        .connectionSpecs(listOf(ConnectionSpec.MODERN_TLS)) // لا CLEARTEXT
        .followRedirects(false)
        .followSslRedirects(false)
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .build()

    private val json = "application/json; charset=utf-8".toMediaType()

    fun pair(code: String, name: String): ApiResult =
        exec(Request.Builder().url("$base/v1/device/pair")
            .post(Json.pairBody(code, name).toByteArray(Charsets.UTF_8).toRequestBody(json)))

    fun config(): ApiResult = signed("GET", "/v1/device/config", null)
    fun postEvents(body: String): ApiResult = signed("POST", "/v1/device/events", body)
    fun heartbeat(appVersion: String): ApiResult = signed("POST", "/v1/device/heartbeat", Json.heartbeatBody(appVersion))
    fun unpair(): ApiResult = signed("POST", "/v1/device/unpair", Json.EMPTY_OBJECT)

    private fun signed(method: String, path: String, body: String?): ApiResult {
        val id = store.deviceId
        val secret = store.secret
        if (id.isNullOrEmpty() || secret.isNullOrEmpty()) return ApiResult.Revoked
        val bytes = (body ?: "").toByteArray(Charsets.UTF_8)
        val h = RequestSigner.headers(id, secret, bytes, System.currentTimeMillis() / 1000)
        val b = Request.Builder().url("$base$path")
        for ((k, v) in h.asMap()) b.header(k, v)
        if (method == "GET") b.get() else b.post(bytes.toRequestBody(json))
        return exec(b)
    }

    private fun exec(b: Request.Builder): ApiResult {
        if (!isHttps) return ApiResult.Transient
        b.header("User-Agent", "SabyorVerify-Android/${BuildConfig.VERSION_NAME}")
        return try {
            http.newCall(b.build()).execute().use { r ->
                val text = r.body?.string().orEmpty()
                val code = r.code
                if (code in 200..299) return ApiResult.Ok(text)
                val err = parseError(text)
                when {
                    (code == 401 || code == 403) && err.first == "device_revoked" -> ApiResult.Revoked
                    code == 401 || code == 403 || code == 408 || code == 429 || code >= 500 -> ApiResult.Transient
                    else -> ApiResult.Rejected(code, err.first, err.second)
                }
            }
        } catch (e: IOException) {
            ApiResult.Transient
        }
    }

    private fun parseError(text: String): Pair<String?, String?> = try {
        val e = JSONObject(text).optJSONObject("error")
        Pair(e?.optString("code")?.takeIf { it.isNotEmpty() }, e?.optString("message")?.takeIf { it.isNotEmpty() })
    } catch (e: Exception) { Pair(null, null) }
}
