// SPDX-License-Identifier: GPL-3.0-or-later
package io.github.spider19996.thirstradar;

import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * The quick settings tile. The account's key lives in the browser, so the tile cannot send anything by
 * itself: it opens the web app, which announces the beer after a short countdown.
 */
public class BeerTileService extends TileService {
  @Override
  public void onStartListening() {
    Tile tile = getQsTile();
    if (tile == null) return;
    tile.setState(Tile.STATE_INACTIVE);
    tile.updateTile();
  }

  @Override
  public void onClick() {
    if (isLocked()) unlockAndRun(this::open);
    else open();
  }

  @SuppressWarnings("deprecation")
  private void open() {
    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.start_url) + "?quick=bier"), this, LauncherActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    if (Build.VERSION.SDK_INT >= 34)
      startActivityAndCollapse(PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    else startActivityAndCollapse(intent);
  }
}
