package com.sabyor.verify.app

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import androidx.core.app.NotificationManagerCompat
import com.sabyor.verify.BuildConfig
import com.sabyor.verify.R
import org.json.JSONObject
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {
    private val io = Executors.newSingleThreadExecutor()
    private lateinit var consent: SwitchCompat
    private lateinit var pairSection: View
    private lateinit var statusSection: View
    private lateinit var pairMessage: TextView
    private lateinit var pairButton: Button
    private lateinit var openAccess: Button
    private var binding = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        consent = findViewById(R.id.consentSwitch)
        pairSection = findViewById(R.id.pairSection)
        statusSection = findViewById(R.id.statusSection)
        pairMessage = findViewById(R.id.pairMessage)
        pairButton = findViewById(R.id.pairButton)
        openAccess = findViewById(R.id.openAccessButton)
        findViewById<EditText>(R.id.nameInput).setText(Build.MODEL ?: "Android")

        consent.setOnCheckedChangeListener { _, checked ->
            if (binding) return@setOnCheckedChangeListener
            Graph.store(this).consent = checked
            render()
        }
        pairButton.setOnClickListener { doPair() }
        openAccess.setOnClickListener {
            // الموافقة الصريحة أولاً، ثم فقط نفتح إعدادات النظام.
            if (Graph.store(this).consent) startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }
        findViewById<Button>(R.id.batteryButton).setOnClickListener {
            startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        }
        findViewById<Button>(R.id.unpairButton).setOnClickListener { confirmUnpair() }
    }

    override fun onResume() {
        super.onResume()
        if (Graph.store(this).isPaired) Scheduler.ensurePeriodicHeartbeat(this)
        render()
    }

    private fun render() {
        val store = Graph.store(this)
        binding = true
        consent.isChecked = store.consent
        binding = false

        findViewById<View>(R.id.revokedNotice).visibility = if (store.revokedNotice && !store.isPaired) View.VISIBLE else View.GONE

        val paired = store.isPaired
        pairSection.visibility = if (!paired && store.consent) View.VISIBLE else View.GONE
        statusSection.visibility = if (paired) View.VISIBLE else View.GONE
        consent.isEnabled = true

        if (paired) {
            val access = NotificationManagerCompat.getEnabledListenerPackages(this).contains(packageName)
            findViewById<TextView>(R.id.statusAccess).apply {
                setText(if (access) R.string.status_access_yes else R.string.status_access_no)
                setTextColor(getColor(if (access) R.color.ok else R.color.warn))
            }
            val hb = store.lastHeartbeatAtMs
            findViewById<TextView>(R.id.statusHeartbeat).text = when {
                hb == 0L -> getString(R.string.status_heartbeat_none)
                else -> {
                    val min = ((System.currentTimeMillis() - hb) / 60000).toInt().coerceAtLeast(0)
                    if (min < 120) getString(R.string.status_heartbeat_fmt, min)
                    else getString(R.string.status_heartbeat_hours_fmt, min / 60)
                }
            }
            findViewById<TextView>(R.id.statusCounts).text = getString(
                R.string.status_counts_fmt, store.sentCount, Graph.queue(this).size(), store.droppedCount,
            )
            findViewById<View>(R.id.statusUpdate).visibility =
                if (store.minAppVersion > BuildConfig.VERSION_CODE) View.VISIBLE else View.GONE
            openAccess.isEnabled = store.consent
            openAccess.setText(if (store.consent) R.string.open_access_button else R.string.open_access_needs_consent)
        }
    }

    private fun doPair() {
        val code = findViewById<EditText>(R.id.codeInput).text.toString().trim()
        val name = findViewById<EditText>(R.id.nameInput).text.toString().trim().ifEmpty { "Android" }
        if (code.isEmpty()) { showPairMsg(getString(R.string.pair_err_empty)); return }
        val api = Graph.api(this)
        if (!api.isHttps) { showPairMsg(getString(R.string.pair_err_https)); return }
        pairButton.isEnabled = false
        pairButton.setText(R.string.pair_busy)
        pairMessage.visibility = View.GONE
        io.execute {
            val r = api.pair(code, name)
            runOnUiThread {
                pairButton.isEnabled = true
                pairButton.setText(R.string.pair_button)
                when (r) {
                    is ApiResult.Ok -> {
                        val ok = try {
                            val o = JSONObject(r.body)
                            val id = o.getString("device_id"); val sec = o.getString("secret")
                            if (id.isEmpty() || sec.isEmpty()) false
                            else { Graph.store(this).savePairing(id, sec); Graph.store(this).revokedNotice = false; true }
                        } catch (e: Exception) { false }
                        if (ok) {
                            findViewById<EditText>(R.id.codeInput).setText("")
                            Scheduler.ensurePeriodicHeartbeat(this)
                            Scheduler.enqueueHeartbeatNow(this)
                            render()
                        } else showPairMsg(getString(R.string.pair_err_generic))
                    }
                    is ApiResult.Rejected -> showPairMsg(r.message ?: getString(R.string.pair_err_generic))
                    else -> showPairMsg(getString(R.string.pair_err_network))
                }
            }
        }
    }

    private fun showPairMsg(m: String) { pairMessage.text = m; pairMessage.visibility = View.VISIBLE }

    private fun confirmUnpair() {
        AlertDialog.Builder(this)
            .setTitle(R.string.unpair_confirm_title)
            .setMessage(R.string.unpair_confirm_body)
            .setPositiveButton(R.string.yes) { _, _ -> doUnpair() }
            .setNegativeButton(R.string.cancel, null)
            .show()
    }

    private fun doUnpair() {
        io.execute {
            val r = Graph.api(this).unpair()
            runOnUiThread {
                when (r) {
                    is ApiResult.Ok, is ApiResult.Revoked, is ApiResult.Rejected -> { Graph.wipeAll(this); afterUnpair() }
                    is ApiResult.Transient -> AlertDialog.Builder(this)
                        .setTitle(R.string.unpair_offline_title)
                        .setMessage(R.string.unpair_offline_body)
                        .setPositiveButton(R.string.unpair_local_only) { _, _ -> Graph.wipeAll(this); afterUnpair() }
                        .setNegativeButton(R.string.cancel, null)
                        .show()
                }
            }
        }
    }

    private fun afterUnpair() {
        android.widget.Toast.makeText(this, R.string.unpair_done, android.widget.Toast.LENGTH_LONG).show()
        render()
    }
}
