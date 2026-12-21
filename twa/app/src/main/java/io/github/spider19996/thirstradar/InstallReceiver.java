// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.spider19996.thirstradar;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Gets the installer's answer: shows its confirmation, and forgets the download once it is installed or failed. */
public class InstallReceiver extends BroadcastReceiver {
  @SuppressWarnings("deprecation")
  @Override
  public void onReceive(Context c, Intent intent) {
    int status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      Intent confirm = intent.getParcelableExtra(Intent.EXTRA_INTENT);
      if (confirm != null) c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
    } else if (status != PackageInstaller.STATUS_SUCCESS) {
      // A failed or refused install: drop the file so the next check fetches it again.
      Updater.file(c).delete();
      Updater.prefs(c).edit().remove("ready").apply();
    }
  }
}
