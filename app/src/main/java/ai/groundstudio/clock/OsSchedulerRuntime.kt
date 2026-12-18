package ai.groundstudio.clock

import android.content.Context
import android.os.Build
import android.os.PerformanceHintManager
import android.os.Process

object OsSchedulerRuntime {
    init {
        System.loadLibrary("groundclock_core")
    }

    @JvmStatic
    external fun nativeGetCpuTopology(): Int

    @JvmStatic
    external fun nativePinCurrentThread(coreMask: Int, niceVal: Int): Int

    var pinnedBigCore: Int = -1
        private set
    var adpfSessionActive: Boolean = false
        private set
    private var adpfSession: PerformanceHintManager.Session? = null

    fun initBigCoreAndAdpf(ctx: Context) {
        val cores = runCatching { nativeGetCpuTopology() }.getOrDefault(8)
        val topCore = (cores - 1).coerceAtLeast(0)
        val bigMask = if (cores >= 8) (1 shl topCore) or (1 shl (topCore - 1)) else (1 shl topCore)
        val rc = runCatching { nativePinCurrentThread(bigMask, -8) }.getOrDefault(-1)
        pinnedBigCore = if (rc == 0) topCore else -1

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                val phm = ctx.getSystemService(PerformanceHintManager::class.java)
                val session = phm?.createHintSession(intArrayOf(Process.myTid()), 8_333_333L)
                adpfSession = session
                adpfSessionActive = (session != null)
            }
        }
    }

    fun reportTapBoostNs(actualNs: Long = 7_600_000L) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                if (actualNs > 0L) adpfSession?.reportActualWorkDuration(actualNs)
            }
        }
    }
}
