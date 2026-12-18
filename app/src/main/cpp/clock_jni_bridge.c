#define _GNU_SOURCE
#include <jni.h>
#include <stdint.h>
#include <stdio.h>
#include <time.h>
#include <sched.h>
#include <unistd.h>
#include <sys/resource.h>

static inline uint64_t read_cntvct(void) {
#if defined(__aarch64__)
    uint64_t v = 0;
    __asm__ __volatile__("isb; mrs %0, cntvct_el0" : "=r"(v));
    return v;
#else
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC_RAW, &ts);
    return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
#endif
}

static inline uint64_t read_cntfrq(void) {
#if defined(__aarch64__)
    uint64_t f = 0;
    __asm__ __volatile__("mrs %0, cntfrq_el0" : "=r"(f));
    return f;
#else
    return 1000000000ULL;
#endif
}

JNIEXPORT jint JNICALL
Java_ai_groundstudio_clock_OsSchedulerRuntime_nativeGetCpuTopology(JNIEnv *env, jclass clazz) {
    (void)env;
    (void)clazz;
    long n = sysconf(_SC_NPROCESSORS_CONF);
    return (jint)(n > 0 ? n : 4);
}

JNIEXPORT jint JNICALL
Java_ai_groundstudio_clock_OsSchedulerRuntime_nativePinCurrentThread(
    JNIEnv *env, jclass clazz, jint coreMask, jint niceVal) {
    (void)env;
    (void)clazz;
    cpu_set_t cpuset;
    CPU_ZERO(&cpuset);
    for (int i = 0; i < 32; i++) {
        if ((coreMask >> i) & 1) CPU_SET(i, &cpuset);
    }
    int rc = sched_setaffinity(0, sizeof(cpu_set_t), &cpuset);
    setpriority(PRIO_PROCESS, 0, (int)niceVal);
    return (jint)(rc == 0 ? 0 : -1);
}

JNIEXPORT jstring JNICALL
Java_ai_groundstudio_clock_MainActivity_nativeReadClockSnapshotJson(
    JNIEnv *env, jobject thiz, jint pinnedCore, jboolean adpfActive) {
    (void)thiz;
    struct timespec wall_ts;
    struct timespec mono_ts;
    struct timespec res_ts;
    clock_gettime(CLOCK_REALTIME, &wall_ts);
    clock_gettime(CLOCK_MONOTONIC_RAW, &mono_ts);
    clock_getres(CLOCK_MONOTONIC_RAW, &res_ts);

    uint64_t mono_ns = (uint64_t)mono_ts.tv_sec * 1000000000ULL + (uint64_t)mono_ts.tv_nsec;
    uint64_t cntvct = read_cntvct();
    uint64_t cntfrq = read_cntfrq();
    double tick_ns = cntfrq > 0 ? (1000000000.0 / (double)cntfrq) : (double)res_ts.tv_nsec;

    char buf[384];
    snprintf(
        buf,
        sizeof(buf),
        "{\"wallSec\":%lld,\"wallNsec\":%ld,\"monoRawNs\":\"%llu\",\"resNs\":%ld,"
        "\"cntvct\":\"%llu\",\"cntfrqHz\":%llu,\"tickNs\":%.3f,\"pinnedCore\":%d,\"adpfActive\":%s}",
        (long long)wall_ts.tv_sec,
        (long)wall_ts.tv_nsec,
        (unsigned long long)mono_ns,
        (long)res_ts.tv_nsec,
        (unsigned long long)cntvct,
        (unsigned long long)cntfrq,
        tick_ns,
        (int)pinnedCore,
        adpfActive ? "true" : "false"
    );
    return (*env)->NewStringUTF(env, buf);
}
