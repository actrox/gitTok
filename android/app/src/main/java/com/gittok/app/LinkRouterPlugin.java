package com.gittok.app;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Routes GitHub links into the in-app GitHub browser and everything else into the system browser. */
@CapacitorPlugin(name = "LinkRouter")
public class LinkRouterPlugin extends Plugin {
    @PluginMethod
    public void openGitHub(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing URL.");
            return;
        }
        try {
            Intent intent = new Intent(getContext(), GitHubBrowserActivity.class);
            intent.putExtra(GitHubBrowserActivity.EXTRA_URL, url);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject("Unable to open the in-app GitHub browser.", error);
        }
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing URL.");
            return;
        }
        if (ExternalBrowser.open(getContext(), Uri.parse(url))) {
            call.resolve();
        } else {
            call.reject("No browser available.");
        }
    }
}
