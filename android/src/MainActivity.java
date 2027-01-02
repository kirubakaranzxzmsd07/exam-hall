package online.vydran.exam;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager.LayoutParams;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

// Opens the exam website and locks the phone to it during the test.
public class MainActivity extends Activity {
  static final String SITE = "https://exam.vydran.online/exam/";

  WebView web;
  boolean inTest;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(LayoutParams.FLAG_KEEP_SCREEN_ON);

    web = new WebView(this);
    WebSettings settings = web.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setBuiltInZoomControls(true); // zoom a picture with two fingers
    settings.setDisplayZoomControls(false);
    web.addJavascriptInterface(new Phone(), "ExamApp"); // used in src/exam/calls.js and examLock.js
    web.setWebChromeClient(new WebChromeClient());
    web.setWebViewClient(new Pages());

    FrameLayout screen = new FrameLayout(this);
    screen.setFitsSystemWindows(true); // stay above the keyboard and the phone buttons
    screen.addView(web);
    setContentView(screen);

    listenToButtons();
    openTest(getIntent());
  }

  @Override
  protected void onDestroy() {
    unregisterReceiver(buttons);
    ((ViewGroup) web.getParent()).removeView(web);
    web.destroy(); // stops the page
    super.onDestroy();
  }

  @Override
  protected void onNewIntent(Intent intent) {
    if (intent.getData() != null && !inTest) openTest(intent);
  }

  // the link is examhall://exam/a1b2c3d4e5, without a link the website asks for the code
  void openTest(Intent intent) {
    String code = intent.getData() == null ? "" : intent.getData().getLastPathSegment();
    web.loadUrl(SITE + code);
  }

  // ---------- the lock ----------

  // the website calls these functions
  public class Phone {
    @JavascriptInterface
    public void lock() {
      runOnUiThread(new Runnable() {
        @Override
        public void run() {
          inTest = true;
          getWindow().addFlags(LayoutParams.FLAG_SECURE); // no screenshots
          try {
            if (!isLocked()) startLockTask(); // Android asks the user first
          } catch (Exception e) {
            // another screen is open on top, the website asks to try again
          }
        }
      });
    }

    @JavascriptInterface
    public void unlock() {
      runOnUiThread(new Runnable() {
        @Override
        public void run() {
          inTest = false;
          getWindow().clearFlags(LayoutParams.FLAG_SECURE);
          try {
            stopLockTask();
          } catch (Exception e) {
            // the user pinned the app in the phone menu, then only the user can unpin it
          }
        }
      });
    }

    @JavascriptInterface
    public boolean isLocked() {
      ActivityManager manager = (ActivityManager) getSystemService(ACTIVITY_SERVICE);
      return manager.getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE;
    }

    // 0: no call, 1: it rings, 2: a call is attended, 3: a WhatsApp call is attended
    @JavascriptInterface
    public int callMode() {
      return ((AudioManager) getSystemService(AUDIO_SERVICE)).getMode();
    }
  }

  // ---------- Back, Home and Recents ----------

  // the website asks "Continue test" or "Exit and submit"
  void askToLeave() {
    web.evaluateJavascript("dispatchEvent(new Event('leave'))", null);
  }

  @Override
  public void onBackPressed() {
    if (inTest) askToLeave();
    else if (web.canGoBack()) web.goBack();
    else super.onBackPressed();
  }

  // Home and Recents do nothing when the phone is locked to the test, but Android tells us that they were pressed
  BroadcastReceiver buttons = new BroadcastReceiver() {
    @Override
    public void onReceive(Context context, Intent intent) {
      String reason = intent.getStringExtra("reason");
      if (inTest && ("homekey".equals(reason) || "recentapps".equals(reason))) askToLeave();
    }
  };

  void listenToButtons() {
    IntentFilter filter = new IntentFilter(Intent.ACTION_CLOSE_SYSTEM_DIALOGS);
    if (Build.VERSION.SDK_INT < 33) registerReceiver(buttons, filter);

    // these two are newer than the tools that build this app, so we call them by name
    try {
      if (Build.VERSION.SDK_INT >= 33) {
        int onlyFromAndroid = 4; // RECEIVER_NOT_EXPORTED
        Context.class
            .getMethod("registerReceiver", BroadcastReceiver.class, IntentFilter.class, int.class)
            .invoke(this, buttons, filter, onlyFromAndroid);
      }
      if (Build.VERSION.SDK_INT >= 31) {
        // hides floating apps, for example chat bubbles
        Window.class.getMethod("setHideOverlayWindows", boolean.class).invoke(getWindow(), true);
      }
    } catch (Exception e) {
      // the app works without them
    }
  }

  // ---------- pages ----------

  class Pages extends WebViewClient {
    @Override
    public boolean shouldOverrideUrlLoading(WebView view, String url) {
      return !url.startsWith(SITE); // only the exam website opens here
    }

    @Override
    public void onReceivedError(final WebView view, final WebResourceRequest request, WebResourceError error) {
      if (!request.isForMainFrame()) return;
      String text = "<h3 style='margin-top: 40vh; text-align: center'>No internet. Trying again&hellip;</h3>";
      view.loadData(text, "text/html", "utf-8");
      view.postDelayed(new Runnable() {
        @Override
        public void run() {
          view.loadUrl(request.getUrl().toString());
        }
      }, 3000);
    }
  }
}
