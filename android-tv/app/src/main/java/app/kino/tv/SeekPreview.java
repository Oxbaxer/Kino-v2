package app.kino.tv;

import android.app.Activity;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapRegionDecoder;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.os.Handler;
import android.os.Looper;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewOutlineProvider;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.SeekBar;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * The picture of the film above the seek bar. The server cuts them at regular times, many to a sheet
 * (the page's previews.js says where they are). A sheet is fetched once and only the picture needed is decoded.
 */
final class SeekPreview {
    private static final int KEPT_SHEETS = 4;
    private static final int MAX_SHEET_BYTES = 12 * 1024 * 1024;
    private static final long WAIT_MS = 120L;   // a finger passing by asks for nothing

    private final String url;
    private final Map<String, String> headers;
    private final int width;
    private final int height;
    private final int cols;
    private final int rows;
    private final int count;
    private final long intervalMs;

    private final ImageView view;
    private final int viewWidth;
    private final int gap;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    /** Only the worker touches it. */
    private final Map<Integer, byte[]> sheets = new LinkedHashMap<Integer, byte[]>(8, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<Integer, byte[]> eldest) {
            return size() > KEPT_SHEETS;
        }
    };
    private volatile int wanted = -1;
    private volatile boolean closed;
    private Runnable pending;

    /** Null when the server has no picture of this film. */
    static SeekPreview from(Activity activity, JSONObject p, Map<String, String> headers) {
        if (p == null || p.optString("url").isEmpty()) return null;
        for (String key : new String[]{"width", "height", "cols", "rows", "count", "intervalMs"}) {
            if (p.optInt(key) <= 0) return null;
        }
        return new SeekPreview(activity, p, headers);
    }

    private SeekPreview(Activity activity, JSONObject p, Map<String, String> headers) {
        url = p.optString("url");
        this.headers = headers;
        width = p.optInt("width");
        height = p.optInt("height");
        cols = p.optInt("cols");
        rows = p.optInt("rows");
        count = p.optInt("count");
        intervalMs = p.optInt("intervalMs");

        viewWidth = dp(activity, 224);
        gap = dp(activity, 10);
        view = new ImageView(activity);
        view.setScaleType(ImageView.ScaleType.CENTER_CROP);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(220, 12, 13, 16));
        bg.setCornerRadius(dp(activity, 12));
        view.setBackground(bg);
        view.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View v, Outline outline) {
                outline.setRoundRect(0, 0, v.getWidth(), v.getHeight(), dp(activity, 12));
            }
        });
        view.setClipToOutline(true);
        view.setVisibility(View.GONE);
        view.setLayoutParams(new FrameLayout.LayoutParams(viewWidth, viewWidth * height / width, Gravity.TOP | Gravity.START));
    }

    View getView() {
        return view;
    }

    /** Shows the picture at posMs, above the thumb of the bar. */
    void show(long posMs, SeekBar bar, ViewGroup root, long durationMs) {
        if (closed || durationMs <= 0) return;
        place(posMs, bar, root, durationMs);
        final int n = (int) Math.min(count - 1, Math.max(0L, posMs / intervalMs));
        if (n == wanted) return;
        wanted = n;
        main.removeCallbacks(pending);
        pending = () -> worker.execute(() -> load(n));
        main.postDelayed(pending, view.getVisibility() == View.VISIBLE ? 0L : WAIT_MS);
    }

    void hide() {
        wanted = -1;
        main.removeCallbacks(pending);
        view.setVisibility(View.GONE);
        view.setImageDrawable(null);
    }

    void close() {
        closed = true;
        hide();
        worker.shutdownNow();
    }

    private void place(long posMs, SeekBar bar, ViewGroup root, long durationMs) {
        int[] at = new int[2];
        int[] origin = new int[2];
        bar.getLocationInWindow(at);
        root.getLocationInWindow(origin);
        int track = bar.getWidth() - bar.getPaddingLeft() - bar.getPaddingRight();
        float x = at[0] - origin[0] + bar.getPaddingLeft() + track * (float) posMs / durationMs - viewWidth / 2f;
        view.setX(Math.max(gap, Math.min(root.getWidth() - viewWidth - gap, x)));
        view.setY(Math.max(gap, at[1] - origin[1] - view.getLayoutParams().height - gap));
    }

    private void load(int n) {
        if (closed || n != wanted) return;
        int each = cols * rows;
        try {
            byte[] sheet = sheets.get(n / each);
            if (sheet == null) {
                sheet = fetch(url.replace("{n}", String.valueOf(n / each)));
                sheets.put(n / each, sheet);
            }
            Bitmap picture = cut(sheet, (n % each) % cols, (n % each) / cols);
            main.post(() -> {
                if (closed || wanted < 0) return;
                if (n != wanted && view.getVisibility() == View.VISIBLE) return;
                view.setImageBitmap(picture);
                view.setVisibility(View.VISIBLE);
            });
        } catch (IOException | RuntimeException ignored) {
            // No picture for this moment: the time above the bar is enough.
        }
    }

    private Bitmap cut(byte[] sheet, int col, int row) throws IOException {
        BitmapRegionDecoder decoder = BitmapRegionDecoder.newInstance(sheet, 0, sheet.length, false);
        try {
            Rect r = new Rect(col * width, row * height, (col + 1) * width, (row + 1) * height);
            if (!r.intersect(0, 0, decoder.getWidth(), decoder.getHeight())) throw new IOException("outside the sheet");
            BitmapFactory.Options options = new BitmapFactory.Options();
            options.inPreferredConfig = Bitmap.Config.RGB_565;
            Bitmap picture = decoder.decodeRegion(r, options);
            if (picture == null) throw new IOException("unreadable sheet");
            return picture;
        } finally {
            decoder.recycle();
        }
    }

    private byte[] fetch(String address) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) new URL(address).openConnection();
        try {
            conn.setConnectTimeout(8_000);
            conn.setReadTimeout(15_000);
            for (Map.Entry<String, String> h : headers.entrySet()) conn.setRequestProperty(h.getKey(), h.getValue());
            if (conn.getResponseCode() != HttpURLConnection.HTTP_OK) throw new IOException("HTTP " + conn.getResponseCode());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[32 * 1024];
            try (InputStream in = conn.getInputStream()) {
                for (int read; (read = in.read(buffer)) > 0; ) {
                    out.write(buffer, 0, read);
                    if (closed || out.size() > MAX_SHEET_BYTES) throw new IOException("stopped");
                }
            }
            return out.toByteArray();
        } finally {
            conn.disconnect();
        }
    }

    private static int dp(Activity activity, int value) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, activity.getResources().getDisplayMetrics()));
    }
}
