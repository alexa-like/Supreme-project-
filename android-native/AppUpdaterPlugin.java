package __PACKAGE_NAME__;

import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
  private static final String PREFS_NAME = "sts_app_updater";
  private static final String KEY_DOWNLOAD_ID = "download_id";
  private static final String KEY_FILE_PATH = "file_path";
  private static final String KEY_TARGET_CODE = "target_version_code";
  private static final String KEY_TARGET_NAME = "target_version_name";

  private ScheduledExecutorService poller;

  private SharedPreferences getPrefs() {
    return getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
  }

  private void stopPoller() {
    if (poller != null) {
      poller.shutdownNow();
      poller = null;
    }
  }

  private void startPollingDownload(final long downloadId, final String filePath, final int versionCode, final String versionName) {
    stopPoller();
    poller = Executors.newSingleThreadScheduledExecutor();
    poller.scheduleAtFixedRate(
        () -> {
          try {
            DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {
              stopPoller();
              return;
            }
            DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
            try (Cursor cursor = dm.query(query)) {
              if (cursor == null || !cursor.moveToFirst()) {
                return;
              }
              int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
              int downloadedIdx = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
              int totalIdx = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
              int reasonIdx = cursor.getColumnIndex(DownloadManager.COLUMN_REASON);

              int status = statusIdx >= 0 ? cursor.getInt(statusIdx) : DownloadManager.STATUS_PENDING;
              long bytesDownloaded = downloadedIdx >= 0 ? cursor.getLong(downloadedIdx) : 0;
              long totalBytes = totalIdx >= 0 ? cursor.getLong(totalIdx) : 0;
              int progress = totalBytes > 0 ? (int) Math.min(100, Math.round((bytesDownloaded * 100.0) / totalBytes)) : 0;

              JSObject payload = new JSObject();
              payload.put("downloadId", downloadId);
              payload.put("bytesDownloaded", bytesDownloaded);
              payload.put("totalBytes", totalBytes);
              payload.put("progress", progress);
              payload.put("targetVersionCode", versionCode);
              payload.put("targetVersionName", versionName);

              if (status == DownloadManager.STATUS_SUCCESSFUL) {
                payload.put("status", "completed");
                payload.put("progress", 100);
                payload.put("filePath", filePath);
                notifyListeners("updateDownloadProgress", payload);
                stopPoller();
              } else if (status == DownloadManager.STATUS_FAILED) {
                int reason = reasonIdx >= 0 ? cursor.getInt(reasonIdx) : 0;
                payload.put("status", "failed");
                payload.put("error", "Download failed (code " + reason + ")");
                getPrefs().edit().clear().apply();
                notifyListeners("updateDownloadProgress", payload);
                stopPoller();
              } else {
                payload.put("status", "downloading");
                notifyListeners("updateDownloadProgress", payload);
              }
            }
          } catch (Exception ignored) {
          }
        },
        150,
        450,
        TimeUnit.MILLISECONDS);
  }

  @PluginMethod
  public void getAppVersion(PluginCall call) {
    try {
      PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
      long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? info.getLongVersionCode() : info.versionCode;
      String versionName = info.versionName != null ? info.versionName : "1.0.0";

      JSObject ret = new JSObject();
      ret.put("versionCode", versionCode);
      ret.put("versionName", versionName);
      ret.put("packageName", getContext().getPackageName());
      call.resolve(ret);
    } catch (Exception e) {
      call.reject("Unable to read installed app version", e);
    }
  }

  @PluginMethod
  public void startBackgroundDownload(PluginCall call) {
    String url = call.getString("url", "");
    if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
      call.reject("Valid HTTPS APK download URL is required.");
      return;
    }

    String rawFileName = call.getString("fileName", "supreme-update.apk");
    String safeFileName = (rawFileName != null ? rawFileName : "supreme-update.apk")
        .replaceAll("[^a-zA-Z0-9._-]", "_");
    if (!safeFileName.endsWith(".apk")) {
      safeFileName = safeFileName + ".apk";
    }

    String title = call.getString("title", "Downloading App Update");
    int targetVersionCode = call.getInt("versionCode", 0);
    String targetVersionName = call.getString("versionName", "");

    try {
      Context context = getContext();
      File downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
      if (downloadDir == null) {
        call.reject("External downloads directory unavailable.");
        return;
      }
      if (!downloadDir.exists()) {
        downloadDir.mkdirs();
      }
      File targetFile = new File(downloadDir, safeFileName);
      if (targetFile.exists()) {
        targetFile.delete();
      }

      DownloadManager dm = (DownloadManager) context.getSystemService(Context.DOWNLOAD_SERVICE);
      if (dm == null) {
        call.reject("Android DownloadManager unavailable.");
        return;
      }

      long previousId = getPrefs().getLong(KEY_DOWNLOAD_ID, -1);
      if (previousId > 0) {
        try {
          dm.remove(previousId);
        } catch (Exception ignored) {
        }
      }

      DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
      request.setTitle(title != null ? title : "Downloading App Update");
      request.setDescription("Downloading update in background...");
      request.setMimeType("application/vnd.android.package-archive");
      request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
      request.setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, safeFileName);
      request.setAllowedOverMetered(true);
      request.setAllowedOverRoaming(true);

      long downloadId = dm.enqueue(request);
      String filePath = targetFile.getAbsolutePath();

      getPrefs()
          .edit()
          .putLong(KEY_DOWNLOAD_ID, downloadId)
          .putString(KEY_FILE_PATH, filePath)
          .putInt(KEY_TARGET_CODE, targetVersionCode)
          .putString(KEY_TARGET_NAME, targetVersionName != null ? targetVersionName : "")
          .apply();

      startPollingDownload(downloadId, filePath, targetVersionCode, targetVersionName != null ? targetVersionName : "");

      JSObject ret = new JSObject();
      ret.put("started", true);
      ret.put("downloadId", downloadId);
      ret.put("filePath", filePath);
      call.resolve(ret);
    } catch (Exception e) {
      call.reject("Failed to start background download: " + e.getMessage(), e);
    }
  }

  @PluginMethod
  public void getDownloadState(PluginCall call) {
    JSObject ret = new JSObject();
    SharedPreferences prefs = getPrefs();
    long downloadId = prefs.getLong(KEY_DOWNLOAD_ID, -1);
    String filePath = prefs.getString(KEY_FILE_PATH, "");
    int targetCode = prefs.getInt(KEY_TARGET_CODE, 0);
    String targetName = prefs.getString(KEY_TARGET_NAME, "");

    if (downloadId <= 0) {
      ret.put("status", "idle");
      ret.put("progress", 0);
      call.resolve(ret);
      return;
    }

    DownloadManager dm = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
    if (dm == null) {
      ret.put("status", "idle");
      ret.put("progress", 0);
      call.resolve(ret);
      return;
    }

    DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
    try (Cursor cursor = dm.query(query)) {
      if (cursor == null || !cursor.moveToFirst()) {
        prefs.edit().clear().apply();
        ret.put("status", "idle");
        ret.put("progress", 0);
        call.resolve(ret);
        return;
      }

      int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
      int downloadedIdx = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
      int totalIdx = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
      int status = statusIdx >= 0 ? cursor.getInt(statusIdx) : DownloadManager.STATUS_PENDING;
      long bytesDownloaded = downloadedIdx >= 0 ? cursor.getLong(downloadedIdx) : 0;
      long totalBytes = totalIdx >= 0 ? cursor.getLong(totalIdx) : 0;
      int progress = totalBytes > 0 ? (int) Math.min(100, Math.round((bytesDownloaded * 100.0) / totalBytes)) : 0;

      ret.put("downloadId", downloadId);
      ret.put("bytesDownloaded", bytesDownloaded);
      ret.put("totalBytes", totalBytes);
      ret.put("targetVersionCode", targetCode);
      ret.put("targetVersionName", targetName);

      if (status == DownloadManager.STATUS_SUCCESSFUL && filePath != null && new File(filePath).exists()) {
        ret.put("status", "completed");
        ret.put("progress", 100);
        ret.put("filePath", filePath);
      } else if (status == DownloadManager.STATUS_RUNNING || status == DownloadManager.STATUS_PENDING || status == DownloadManager.STATUS_PAUSED) {
        ret.put("status", "downloading");
        ret.put("progress", progress);
        startPollingDownload(downloadId, filePath != null ? filePath : "", targetCode, targetName != null ? targetName : "");
      } else {
        prefs.edit().clear().apply();
        ret.put("status", "idle");
        ret.put("progress", 0);
      }
      call.resolve(ret);
    } catch (Exception e) {
      ret.put("status", "idle");
      ret.put("progress", 0);
      call.resolve(ret);
    }
  }

  @PluginMethod
  public void installDownloadedUpdate(PluginCall call) {
    try {
      Context context = getContext();
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.getPackageManager().canRequestPackageInstalls()) {
        Intent permIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
        permIntent.setData(Uri.parse("package:" + context.getPackageName()));
        permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(permIntent);

        JSObject ret = new JSObject();
        ret.put("launched", false);
        ret.put("needsInstallPermission", true);
        call.resolve(ret);
        return;
      }

      String filePath = call.getString("filePath", "");
      if (filePath == null || filePath.isEmpty()) {
        filePath = getPrefs().getString(KEY_FILE_PATH, "");
      }
      if (filePath == null || filePath.isEmpty()) {
        call.reject("No downloaded APK file found.");
        return;
      }

      File apkFile = new File(filePath);
      if (!apkFile.exists()) {
        getPrefs().edit().clear().apply();
        call.reject("Downloaded APK file no longer exists. Please download again.");
        return;
      }

      Uri apkUri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", apkFile);
      Intent installIntent = new Intent(Intent.ACTION_VIEW);
      installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
      installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
      context.startActivity(installIntent);

      JSObject ret = new JSObject();
      ret.put("launched", true);
      ret.put("needsInstallPermission", false);
      call.resolve(ret);
    } catch (Exception e) {
      call.reject("Unable to launch Android installer: " + e.getMessage(), e);
    }
  }

  @PluginMethod
  public void clearDownloadedUpdate(PluginCall call) {
    try {
      SharedPreferences prefs = getPrefs();
      String filePath = prefs.getString(KEY_FILE_PATH, "");
      if (filePath != null && !filePath.isEmpty()) {
        File file = new File(filePath);
        if (file.exists()) {
          file.delete();
        }
      }
      prefs.edit().clear().apply();
      stopPoller();
      call.resolve();
    } catch (Exception e) {
      call.resolve();
    }
  }
}
