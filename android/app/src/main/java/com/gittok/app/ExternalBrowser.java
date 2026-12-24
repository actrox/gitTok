package com.gittok.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;

/** Opens non-GitHub links in the system's default browser when possible. */
final class ExternalBrowser {
    private ExternalBrowser() {}

    static boolean open(Context context, Uri uri) {
        if (context == null || uri == null) return false;

        String scheme = uri.getScheme();
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);

        if ("http".equals(scheme) || "https".equals(scheme)) {
            // Resolve the browser with a generic URL so the browser's App Links
            // cannot redirect a YouTube/Twitter/etc. link into another app.
            Intent browserQuery = new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com"));
            ResolveInfo browser = context
                .getPackageManager()
                .resolveActivity(browserQuery, PackageManager.MATCH_DEFAULT_ONLY);
            if (browser != null && browser.activityInfo != null) {
                intent.setPackage(browser.activityInfo.packageName);
            }
        }

        if (!(context instanceof Activity)) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        }

        try {
            context.startActivity(intent);
            return true;
        } catch (ActivityNotFoundException | SecurityException first) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, uri);
                if (!(context instanceof Activity)) {
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                }
                context.startActivity(fallback);
                return true;
            } catch (ActivityNotFoundException | SecurityException second) {
                return false;
            }
        }
    }
}
