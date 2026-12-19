# Ground Studio Standard R8 Optimization & Safety Rules
# Keep JNI native methods
-keepclasseswithmembernames class * {
    native <methods>;
}

# Keep WebView @JavascriptInterface bridge methods
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*

# Keep Android manifest components
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Service
-keep public class * extends android.content.BroadcastReceiver
-keep public class * extends android.content.ContentProvider

# App-specific JNI / Bridge / SDK keeps
-keep class ai.groundstudio.clock.OsSchedulerRuntime { *; }
-keep class ai.groundstudio.clock.GroundClockBridge { *; }
-keep class ai.groundstudio.clock.MainActivity { *; }
