package app.sakina.quran;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AthanPlugin.class);
        registerPlugin(PlayerPlugin.class);
        registerPlugin(ShellPlugin.class);
        registerPlugin(PlacePlugin.class);
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        if (getBridge() != null) {
            // Recitation moves from ayah to ayah by itself, without a tap for each one.
            getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false);
        }
    }
}
