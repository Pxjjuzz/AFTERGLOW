# WallpaperService and NotificationListenerService are referenced from the
# manifest and from the system, so keep their entry points intact.
-keep class dev.afterglow.wallpaper.render.AfterGlowWallpaperService { *; }
-keep class dev.afterglow.wallpaper.media.MediaListenerService { *; }
