# Keep Capacitor core, bridge, plugins, and JavaScript interfaces intact under R8
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,SourceFile,LineNumberTable
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public *;
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class app.husnmaab.quran.** { *; }

# Keep AndroidX SplashScreen & Notification receivers
-keep class androidx.core.splashscreen.** { *; }
-keep class com.capacitorjs.plugins.** { *; }

# Prevent R8 warnings from optional Play Services / transitive annotations
-dontwarn org.jetbrains.annotations.**
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
