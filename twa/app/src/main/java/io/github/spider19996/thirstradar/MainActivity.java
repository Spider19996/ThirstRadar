// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.spider19996.thirstradar;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/** Opens the web app, and on the side looks for a new APK now and then (unless that is switched off). */
public class MainActivity extends LauncherActivity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    final Context app = getApplicationContext();
    if (!Updater.enabled(app) || !Updater.due(app)) return;
    new Thread(() -> {
      try {
        if (Updater.check(app) > 0) announce(app);
      } catch (Exception ignored) {
        // No network or GitHub is busy: the next start tries again.
      }
    }).start();
  }

  static void announce(Context c) {
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel("update", "Updates", NotificationManager.IMPORTANCE_LOW));
    Intent open = new Intent(c, UpdateActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    PendingIntent tap = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, "update") : new Notification.Builder(c);
    b.setSmallIcon(R.drawable.ic_notification).setContentTitle("DurstRadar").setContentText(c.getString(R.string.update_ready)).setContentIntent(tap).setAutoCancel(true);
    try {
      nm.notify(7, b.build());
    } catch (SecurityException ignored) {
      // Notifications are not allowed: the update is still offered in the app's update screen.
    }
  }
}
