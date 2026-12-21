// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.spider19996.thirstradar;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.TextView;

import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** The update screen: the switch for automatic updates, a manual check and the install. */
public class UpdateActivity extends Activity {
  private TextView status;
  private Button action;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    float d = getResources().getDisplayMetrics().density;
    int pad = (int) (24 * d);
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    box.setPadding(pad, pad * 2, pad, pad);
    setContentView(box);

    TextView title = new TextView(this);
    title.setText(R.string.update_title);
    title.setTextSize(22);
    box.addView(title);

    Switch auto = new Switch(this);
    auto.setText(R.string.update_auto);
    auto.setChecked(Updater.enabled(this));
    auto.setPadding(0, pad, 0, pad / 2);
    auto.setOnCheckedChangeListener((v, on) -> Updater.setEnabled(this, on));
    box.addView(auto);

    TextView hint = new TextView(this);
    hint.setText(R.string.update_hint);
    box.addView(hint);

    status = new TextView(this);
    status.setPadding(0, pad, 0, pad / 2);
    status.setGravity(Gravity.START);
    box.addView(status);

    action = new Button(this);
    action.setOnClickListener(v -> onAction());
    box.addView(action);
    refresh();
  }

  @Override
  protected void onResume() {
    super.onResume();
    if (status != null) refresh();
  }

  private void refresh() {
    boolean ready = Updater.ready(this) > 0;
    status.setText(ready ? R.string.update_ready : R.string.update_idle);
    action.setText(ready ? R.string.update_install : R.string.update_check);
  }

  private void onAction() {
    if (Updater.ready(this) > 0) {
      install();
      return;
    }
    action.setEnabled(false);
    status.setText(R.string.update_checking);
    new Thread(() -> {
      int found = 0;
      boolean failed = false;
      try {
        found = Updater.check(getApplicationContext());
      } catch (Exception e) {
        failed = true;
      }
      final boolean fail = failed;
      final int code = found;
      runOnUiThread(() -> {
        action.setEnabled(true);
        refresh();
        if (fail) status.setText(R.string.update_failed);
        else if (code == 0) status.setText(R.string.update_none);
      });
    }).start();
  }

  private void install() {
    if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
      // The user has to allow this app to install APKs once.
      startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())));
      return;
    }
    try {
      PackageInstaller installer = getPackageManager().getPackageInstaller();
      PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
      int id = installer.createSession(params);
      try (PackageInstaller.Session session = installer.openSession(id);
           InputStream in = new FileInputStream(Updater.file(this));
           OutputStream out = session.openWrite("update", 0, -1)) {
        byte[] buf = new byte[65536];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        session.fsync(out);
        Intent result = new Intent(this, InstallReceiver.class);
        int flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? android.app.PendingIntent.FLAG_MUTABLE : 0);
        session.commit(android.app.PendingIntent.getBroadcast(this, id, result, flags).getIntentSender());
      }
    } catch (Exception e) {
      status.setText(R.string.update_failed);
    }
  }
}
