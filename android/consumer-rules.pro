# jaudiotagger references desktop AWT/ImageIO classes not present on Android.
-dontwarn java.awt.**
-dontwarn javax.imageio.**

# jaudiotagger loads classes and members by name (Class.forName for ID3 frame
# bodies, reflection copy in ID3Tags.copyObject, ASF chunk readers). Keep the
# whole library so R8 does not strip reflectively reached code in release builds.
-keep class org.jaudiotagger.** { *; }
-keepattributes Signature,InnerClasses,EnclosingMethod
