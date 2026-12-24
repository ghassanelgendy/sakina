package app.husnmaab.quran;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Prayer alarms, the notification's stop button, and every system event that drops or shifts alarms. */
public class AthanReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (AthanScheduler.ACTION_FIRE.equals(action)) {
            AthanScheduler.onAlarm(context);
        } else if (AthanScheduler.ACTION_STOP.equals(action)) {
            AthanScheduler.dismiss(context);
        } else {
            // Boot, app update, clock change, exact-alarm permission change. A prayer may have come due meanwhile.
            AthanScheduler.onAlarm(context);
        }
    }
}
