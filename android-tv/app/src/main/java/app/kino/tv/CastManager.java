package app.kino.tv;

import android.app.Activity;
import android.net.Uri;

import androidx.annotation.NonNull;
import androidx.mediarouter.media.MediaControlIntent;
import androidx.mediarouter.media.MediaRouteSelector;
import androidx.mediarouter.media.MediaRouter;

import com.google.android.gms.cast.CastMediaControlIntent;
import com.google.android.gms.cast.MediaInfo;
import com.google.android.gms.cast.MediaLoadRequestData;
import com.google.android.gms.cast.MediaMetadata;
import com.google.android.gms.cast.MediaQueueData;
import com.google.android.gms.cast.MediaQueueItem;
import com.google.android.gms.cast.MediaStatus;
import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.SessionManager;
import com.google.android.gms.cast.framework.SessionManagerListener;
import com.google.android.gms.cast.framework.media.RemoteMediaClient;
import com.google.android.gms.common.images.WebImage;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Native Google Cast ("Cast classique") manager for Android phones/tablets.
 * Discovers Chromecast receivers on the local Wi-Fi via MediaRouter and loads Jellyfin's
 * Chromecast-compatible stream onto the selected device. The episodes that follow are queued on the
 * Chromecast itself, so they go on with the phone asleep; the page is told what plays (« cast » events). Gracefully inactive on TVs or devices
 * without Google Play Services.
 */
final class CastManager {

    /** What the Chromecast does, for the page. */
    interface Listener { void onCast(JSONObject event); }

    private static final long PROGRESS_EVERY_MS = 10_000;

    private final Activity activity;
    private final Listener listener;
    private CastContext castContext;
    private MediaRouter mediaRouter;
    private MediaRouteSelector selector;
    private boolean available;
    private JSONObject pendingMedia;
    private RemoteMediaClient followed;
    private long run;
    private int index;
    private long positionMs;
    private long durationMs;

    private final RemoteMediaClient.Callback mediaCallback = new RemoteMediaClient.Callback() {
        @Override public void onStatusUpdated() { report(); }
    };
    private final RemoteMediaClient.ProgressListener progressListener = (position, duration) -> report();

    private final MediaRouter.Callback routerCallback = new MediaRouter.Callback() {};

    private final SessionManagerListener<CastSession> sessionListener = new SessionManagerListener<CastSession>() {
        @Override public void onSessionStarting(@NonNull CastSession s) {}
        @Override public void onSessionStarted(@NonNull CastSession s, @NonNull String id) { loadPending(s); }
        @Override public void onSessionStartFailed(@NonNull CastSession s, int err) { pendingMedia = null; }
        @Override public void onSessionEnding(@NonNull CastSession s) {}
        @Override public void onSessionEnded(@NonNull CastSession s, int err) { pendingMedia = null; stopFollowing("stopped"); }
        @Override public void onSessionResuming(@NonNull CastSession s, @NonNull String id) {}
        @Override public void onSessionResumed(@NonNull CastSession s, boolean wasSuspended) { loadPending(s); }
        @Override public void onSessionResumeFailed(@NonNull CastSession s, int err) { pendingMedia = null; }
        @Override public void onSessionSuspended(@NonNull CastSession s, int reason) {}
    };

    CastManager(Activity activity, boolean tvMode, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        if (tvMode) return;
        try {
            castContext = CastContext.getSharedInstance(activity);
            mediaRouter = MediaRouter.getInstance(activity);
            selector = new MediaRouteSelector.Builder()
                    .addControlCategory(CastMediaControlIntent.categoryForCast(
                            CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID))
                    .build();
            available = true;
        } catch (Throwable ignored) {
            // Device without Google Play Services: Cast classique stays safely off, Cast+ still works.
            available = false;
        }
    }

    boolean isAvailable() {
        return available;
    }

    void onResume() {
        if (!available) return;
        try {
            castContext.getSessionManager().addSessionManagerListener(sessionListener, CastSession.class);
            mediaRouter.addCallback(selector, routerCallback, MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN);
            // The session may have ended while nobody listened.
            if (followed != null && castContext.getSessionManager().getCurrentCastSession() == null) stopFollowing("stopped");
            else report();
        } catch (Throwable ignored) { /* ignore */ }
    }

    void onPause() {
        if (!available) return;
        try {
            mediaRouter.removeCallback(routerCallback);
            castContext.getSessionManager().removeSessionManagerListener(sessionListener, CastSession.class);
        } catch (Throwable ignored) { /* ignore */ }
    }

    String getDevicesJson() {
        JSONArray arr = new JSONArray();
        if (!available || mediaRouter == null || selector == null) return arr.toString();
        try {
            for (MediaRouter.RouteInfo route : mediaRouter.getRoutes()) {
                if (route.isDefault() || route.isBluetooth()) continue;
                if (!route.matchesSelector(selector)) continue;
                if (route.supportsControlCategory(MediaControlIntent.CATEGORY_LIVE_AUDIO)
                        && !route.supportsControlCategory(CastMediaControlIntent.categoryForCast(
                                CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID))) continue;
                JSONObject o = new JSONObject();
                o.put("id", route.getId());
                o.put("name", route.getName());
                arr.put(o);
            }
        } catch (Throwable ignored) { /* ignore */ }
        return arr.toString();
    }

    void startCast(JSONObject media) {
        if (!available || mediaRouter == null || castContext == null || media == null) return;
        String routeId = media.optString("routeId", "");
        if (routeId.isEmpty()) return;
        pendingMedia = media;
        try {
            MediaRouter.RouteInfo target = null;
            for (MediaRouter.RouteInfo r : mediaRouter.getRoutes()) {
                if (routeId.equals(r.getId())) { target = r; break; }
            }
            if (target == null) return;
            CastSession current = castContext.getSessionManager().getCurrentCastSession();
            if (current != null && current.isConnected() && target.isSelected()) {
                loadPending(current);
            } else {
                mediaRouter.selectRoute(target);
            }
        } catch (Throwable ignored) { /* ignore */ }
    }

    void control(String command) {
        if (!available || castContext == null) return;
        try {
            SessionManager sm = castContext.getSessionManager();
            CastSession session = sm.getCurrentCastSession();
            if (session == null) return;
            RemoteMediaClient rmc = session.getRemoteMediaClient();
            if ("pause".equalsIgnoreCase(command) && rmc != null) {
                rmc.pause();
            } else if ("play".equalsIgnoreCase(command) && rmc != null) {
                rmc.play();
            } else if ("next".equalsIgnoreCase(command) && rmc != null) {
                rmc.queueNext(null);
            } else if ("stop".equalsIgnoreCase(command)) {
                stopFollowing(null);
                if (rmc != null) rmc.stop();
                sm.endCurrentSession(true);
            }
        } catch (Throwable ignored) { /* ignore */ }
    }

    private void loadPending(CastSession session) {
        JSONObject media = pendingMedia;
        if (media == null || session == null) return;
        RemoteMediaClient rmc = session.getRemoteMediaClient();
        if (rmc == null) return;
        pendingMedia = null;
        try {
            String url = media.optString("url", "");
            if (url.isEmpty()) return;
            long startMs = Math.max(0L, media.optLong("startMs", 0L));
            long number = media.optLong("run", 0L);
            JSONArray next = media.optJSONArray("next");

            MediaLoadRequestData.Builder req = new MediaLoadRequestData.Builder()
                    .setAutoplay(true)
                    .setCurrentTime(startMs);
            if (next == null || next.length() == 0) {
                req.setMediaInfo(infoOf(media, number, 0));
            } else {
                List<MediaQueueItem> items = new ArrayList<>();
                items.add(new MediaQueueItem.Builder(infoOf(media, number, 0)).setAutoplay(true).build());
                for (int i = 0; i < next.length(); i++) {
                    items.add(new MediaQueueItem.Builder(infoOf(next.getJSONObject(i), number, i + 1)).setAutoplay(true).build());
                }
                req.setQueueData(new MediaQueueData.Builder()
                        .setItems(items)
                        .setStartIndex(0)
                        .setRepeatMode(MediaStatus.REPEAT_MODE_REPEAT_OFF)
                        .build());
            }
            stopFollowing(null);
            run = number;
            index = 0;
            positionMs = startMs;
            durationMs = 0;
            followed = rmc;
            rmc.registerCallback(mediaCallback);
            rmc.addProgressListener(progressListener, PROGRESS_EVERY_MS);
            rmc.load(req.build());
        } catch (Throwable ignored) { /* ignore */ }
    }

    /** One title for the Chromecast. The run and its place in the list come back with each status. */
    private static MediaInfo infoOf(JSONObject media, long run, int index) throws Exception {
        String subtitle = media.optString("subtitle", "");
        String image = media.optString("image", "");
        MediaMetadata meta = new MediaMetadata(MediaMetadata.MEDIA_TYPE_MOVIE);
        meta.putString(MediaMetadata.KEY_TITLE, media.optString("title", "Kino"));
        if (!subtitle.isEmpty()) meta.putString(MediaMetadata.KEY_SUBTITLE, subtitle);
        if (image.startsWith("http")) meta.addImage(new WebImage(Uri.parse(image)));
        return new MediaInfo.Builder(media.getString("url"))
                .setStreamType(MediaInfo.STREAM_TYPE_BUFFERED)
                .setContentType(media.optString("mimeType", "video/mp4"))
                .setMetadata(meta)
                .setCustomData(new JSONObject().put("run", run).put("index", index))
                .build();
    }

    /** Tells the page what plays now; the end of the last title ends the follow-up. */
    private void report() {
        RemoteMediaClient rmc = followed;
        if (rmc == null) return;
        try {
            MediaStatus status = rmc.getMediaStatus();
            if (status == null) return;
            MediaInfo info = status.getMediaInfo();
            JSONObject mine = info == null ? null : info.getCustomData();
            if (mine != null && mine.optLong("run", -1L) != run) return;
            if (status.getPlayerState() == MediaStatus.PLAYER_STATE_IDLE) {
                // Between two titles the next one is already loading.
                if (status.getLoadingItemId() != MediaQueueItem.INVALID_ITEM_ID) return;
                int why = status.getIdleReason();
                if (why == MediaStatus.IDLE_REASON_FINISHED) stopFollowing("ended");
                else if (why == MediaStatus.IDLE_REASON_ERROR) stopFollowing("error");
                else if (why == MediaStatus.IDLE_REASON_CANCELED) stopFollowing("stopped");
                return;
            }
            if (mine == null) return;
            index = mine.optInt("index", index);
            positionMs = rmc.getApproximateStreamPosition();
            durationMs = Math.max(0L, rmc.getStreamDuration());
            emit(rmc.isPaused() ? "paused" : "playing");
        } catch (Throwable ignored) { /* ignore */ }
    }

    /** state: what to tell the page last; null when it already knows. */
    private void stopFollowing(String state) {
        RemoteMediaClient rmc = followed;
        if (rmc == null) return;
        followed = null;
        try {
            rmc.unregisterCallback(mediaCallback);
            rmc.removeProgressListener(progressListener);
        } catch (Throwable ignored) { /* ignore */ }
        if (state != null) emit(state);
    }

    private void emit(String state) {
        try {
            listener.onCast(new JSONObject().put("type", "cast").put("state", state).put("run", run)
                    .put("index", index).put("positionMs", positionMs).put("durationMs", durationMs));
        } catch (Exception ignored) { /* ignore */ }
    }
}
