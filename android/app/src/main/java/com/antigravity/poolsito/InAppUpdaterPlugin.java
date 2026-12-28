package com.antigravity.poolsito;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "InAppUpdater")
public class InAppUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean downloading = false;

    @PluginMethod
    public void getVersion(PluginCall call) {
        try {
            PackageInfo info = getContext()
                .getPackageManager()
                .getPackageInfo(getContext().getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "0.1.0");
            long code = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? info.getLongVersionCode()
                : info.versionCode;
            ret.put("versionCode", code);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo obtener la versión instalada: " + e.getMessage());
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject ret = new JSObject();
        boolean allowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            allowed = getContext().getPackageManager().canRequestPackageInstalls();
        }
        ret.put("allowed", allowed);
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String apkUrl = call.getString("url", "");
        String rawFileName = call.getString("fileName", "Poolsito-update.apk");

        if (apkUrl == null || !apkUrl.startsWith("https://")) {
            call.reject("URL de actualización inválida.");
            return;
        }
        if (downloading) {
            call.reject("Ya hay una descarga en curso.");
            return;
        }

        // Sanitize file name to prevent path traversal
        final String fileName = rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !getContext().getPackageManager().canRequestPackageInstalls()) {
            JSObject evt = new JSObject();
            evt.put("stage", "permission-needed");
            notifyListeners("updateProgress", evt);
            JSObject ret = new JSObject();
            ret.put("started", false);
            ret.put("reason", "permission-needed");
            call.resolve(ret);
            return;
        }

        downloading = true;
        JSObject started = new JSObject();
        started.put("started", true);
        call.resolve(started);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File outFile = null;
            try {
                File dir = new File(getContext().getCacheDir(), "updates");
                if (!dir.exists() && !dir.mkdirs()) {
                    throw new IllegalStateException("No se pudo crear carpeta temporal.");
                }
                // Clear old cached APKs to save device storage
                File[] oldFiles = dir.listFiles();
                if (oldFiles != null) {
                    for (File f : oldFiles) {
                        if (f.isFile()) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }
                outFile = new File(dir, fileName);

                // Follow up to 5 HTTPS redirects (GitHub Releases -> CDN)
                String currentUrl = apkUrl;
                int redirects = 0;
                while (redirects < 6) {
                    URL url = new URL(currentUrl);
                    if (!"https".equalsIgnoreCase(url.getProtocol())) {
                        throw new SecurityException("Se requiere HTTPS para descargar la actualización.");
                    }
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "Poolsito-Android-Updater");
                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                        String next = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (next == null || next.isEmpty()) {
                            throw new IllegalStateException("Redirección sin destino.");
                        }
                        currentUrl = next;
                        redirects++;
                        continue;
                    }
                    if (code < 200 || code >= 300) {
                        throw new IllegalStateException("Error HTTP " + code + " al descargar el APK.");
                    }
                    break;
                }

                long total = conn.getContentLengthLong();
                long received = 0;
                int lastPercent = -1;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        received += read;
                        int percent = total > 0 ? (int) Math.min(100, (received * 100L) / total) : -1;
                        if (percent != lastPercent) {
                            lastPercent = percent;
                            JSObject p = new JSObject();
                            p.put("stage", "downloading");
                            p.put("percent", percent);
                            p.put("received", received);
                            p.put("total", total);
                            notifyListeners("updateProgress", p);
                        }
                    }
                    out.flush();
                }

                JSObject ready = new JSObject();
                ready.put("stage", "installing");
                ready.put("percent", 100);
                notifyListeners("updateProgress", ready);

                launchInstaller(outFile);
            } catch (Exception e) {
                if (outFile != null && outFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    outFile.delete();
                }
                JSObject err = new JSObject();
                err.put("stage", "error");
                err.put("message", e.getMessage() != null ? e.getMessage() : "Error al actualizar.");
                notifyListeners("updateProgress", err);
            } finally {
                if (conn != null) conn.disconnect();
                downloading = false;
            }
        });
    }

    private void launchInstaller(File apkFile) {
        String authority = getContext().getPackageName() + ".fileprovider";
        Uri contentUri = FileProvider.getUriForFile(getContext(), authority, apkFile);
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
