// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.spider19996.thirstradar;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Looks for a newer APK among the GitHub releases and downloads it. Releases are tagged "android-N",
 * where N is the version code. Nothing is installed here: the user confirms in {@link UpdateActivity}.
 */
final class Updater {
  private static final long EVERY = 12 * 60 * 60 * 1000L;
  /** Stores that update the app themselves: the updater starts switched off for them. */
  private static final String[] OTHER_UPDATERS = {"dev.imranr.obtainium", "dev.imranr.obtainium.fdroid", "com.android.vending", "org.fdroid.fdroid", "com.aurora.store", "com.looker.droidify"};

  private Updater() {}

  static SharedPreferences prefs(Context c) {
    return c.getSharedPreferences("updater", Context.MODE_PRIVATE);
  }

  static boolean enabled(Context c) {
    SharedPreferences p = prefs(c);
    if (p.contains("enabled")) return p.getBoolean("enabled", true);
    String from = installer(c);
    for (String other : OTHER_UPDATERS) if (other.equals(from)) return false;
    return true;
  }

  static void setEnabled(Context c, boolean on) {
    prefs(c).edit().putBoolean("enabled", on).apply();
  }

  @SuppressWarnings("deprecation")
  private static String installer(Context c) {
    try {
      PackageManager pm = c.getPackageManager();
      if (Build.VERSION.SDK_INT >= 30) return pm.getInstallSourceInfo(c.getPackageName()).getInstallingPackageName();
      return pm.getInstallerPackageName(c.getPackageName());
    } catch (Exception e) {
      return null;
    }
  }

  @SuppressWarnings("deprecation")
  static int currentCode(Context c) {
    try {
      PackageInfo info = c.getPackageManager().getPackageInfo(c.getPackageName(), 0);
      return (int) (Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : info.versionCode);
    } catch (Exception e) {
      return Integer.MAX_VALUE;
    }
  }

  static File file(Context c) {
    return new File(c.getCacheDir(), "update.apk");
  }

  /** The version code of a downloaded update that is still newer than this app, or 0. */
  static int ready(Context c) {
    int code = prefs(c).getInt("ready", 0);
    if (code > currentCode(c) && file(c).isFile()) return code;
    return 0;
  }

  static boolean due(Context c) {
    return System.currentTimeMillis() - prefs(c).getLong("checked", 0) > EVERY;
  }

  /** Blocking. Returns the version code of the update that is ready to install, or 0 if there is none. */
  static int check(Context c) throws Exception {
    int have = ready(c);
    if (have > 0) return have;
    JSONObject release = new JSONObject(get(c, "https://api.github.com/repos/" + c.getString(R.string.update_repo) + "/releases/latest"));
    prefs(c).edit().putLong("checked", System.currentTimeMillis()).apply();
    String tag = release.getString("tag_name");
    if (!tag.startsWith("android-")) return 0;
    int code = Integer.parseInt(tag.substring(8));
    if (code <= currentCode(c)) return 0;
    JSONArray assets = release.getJSONArray("assets");
    String url = null;
    for (int i = 0; i < assets.length(); i++) {
      JSONObject a = assets.getJSONObject(i);
      if (a.getString("name").endsWith(".apk")) url = a.getString("browser_download_url");
    }
    if (url == null) return 0;
    File part = new File(c.getCacheDir(), "update.part");
    HttpURLConnection conn = open(url);
    try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
      byte[] buf = new byte[16384];
      for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
    } finally {
      conn.disconnect();
    }
    // Only an APK that really is a newer version of this app is kept.
    PackageInfo info = c.getPackageManager().getPackageArchiveInfo(part.getPath(), 0);
    if (info == null || !c.getPackageName().equals(info.packageName)) {
      part.delete();
      return 0;
    }
    file(c).delete();
    if (!part.renameTo(file(c))) return 0;
    prefs(c).edit().putInt("ready", code).apply();
    return code;
  }

  private static HttpURLConnection open(String url) throws Exception {
    HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
    conn.setConnectTimeout(15000);
    conn.setReadTimeout(30000);
    conn.setRequestProperty("User-Agent", "DurstRadar-Android");
    return conn;
  }

  private static String get(Context c, String url) throws Exception {
    HttpURLConnection conn = open(url);
    conn.setRequestProperty("Accept", "application/vnd.github+json");
    try (InputStream in = conn.getInputStream()) {
      java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
      return out.toString("UTF-8");
    } finally {
      conn.disconnect();
    }
  }
}
