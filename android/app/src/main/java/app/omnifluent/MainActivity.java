package app.omnifluent;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.*;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/** Shows the app's pages and gives them what a browser cannot: the phone's voices, its listening, and Bluetooth between phones. */
public class MainActivity extends Activity {
  private static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
  private static final int ASK_MIC = 1, ASK_NEAR = 2;
  private final Handler main = new Handler(Looper.getMainLooper());
  private WebView web;
  private boolean pageReady;
  private String waitingLink;

  // ---- The page ----
  @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
  @Override protected void onCreate(Bundle saved) {
    super.onCreate(saved);
    FrameLayout root = new FrameLayout(this);
    root.setBackgroundColor(Color.parseColor("#142D2A")); // the same green as the splash, until the page sets its own
    web = new WebView(this);
    web.setBackgroundColor(Color.TRANSPARENT);
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    setContentView(root);
    root.setOnApplyWindowInsetsListener((v, in) -> { // keep clear of the system bars and the keyboard
      if (Build.VERSION.SDK_INT >= 30) {
        android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        v.setPadding(i.left, i.top, i.right, i.bottom);
        return WindowInsets.CONSUMED;
      }
      v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
      return in.consumeSystemWindowInsets();
    });
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Bridge(), "Native");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return HOST.equals(r.getUrl().getHost()) ? asset(r.getUrl()) : null; }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (HOST.equals(r.getUrl().getHost())) return false;
        openOutside(r.getUrl()); return true; // other sites never load inside, where the page could reach the phone
      }
      @Override public void onPageFinished(WebView v, String url) { pageReady = true; if (waitingLink != null) { String l = waitingLink; waitingLink = null; tell("t", "link", "url", l); } }
      @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { recreate(); return true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public void onPermissionRequest(PermissionRequest r) {
        main.post(() -> {
          if (!HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
          withMic(ok -> { if (ok) r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else r.deny(); });
        });
      }
    });
    startVoices();
    link(getIntent());
    web.loadUrl(HOME);
  }

  private WebResourceResponse asset(Uri u) {
    String p = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
    Map<String, String> h = new HashMap<>();
    h.put("Cross-Origin-Opener-Policy", "same-origin");
    h.put("Cross-Origin-Embedder-Policy", "credentialless");
    h.put("Cache-Control", "no-cache");
    try {
      if (p.contains("..")) throw new FileNotFoundException();
      InputStream in = getAssets().open("www" + p);
      String type = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".wasm") ? "application/wasm" : p.endsWith(".woff") ? "font/woff" : p.endsWith(".svg") ? "image/svg+xml" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
      return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, 200, "OK", h, in);
    } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", h, new ByteArrayInputStream(new byte[0])); }
  }

  private void tell(Object... kv) {
    JSONObject o = new JSONObject();
    try { for (int i = 0; i < kv.length; i += 2) o.put((String) kv[i], kv[i + 1]); } catch (org.json.JSONException e) { return; }
    String js = "window.onNative&&onNative(" + o + ")";
    main.post(() -> { if (web != null) web.evaluateJavascript(js, null); });
  }
  private void openOutside(Uri u) {
    if (!"https".equals(u.getScheme())) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (android.content.ActivityNotFoundException ignored) { }
  }
  private void link(Intent i) { // coming back from Google sign-in
    Uri u = i == null ? null : i.getData();
    if (u == null || !"omnifluent".equals(u.getScheme())) return;
    i.setData(null);
    if (pageReady) tell("t", "link", "url", u.toString()); else waitingLink = u.toString();
  }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); link(i); }
  @SuppressWarnings("deprecation") @Override public void onBackPressed() { if (pageReady) tell("t", "back"); else super.onBackPressed(); }
  @Override protected void onPause() { super.onPause(); stopListening(); }
  @Override protected void onDestroy() {
    nearStop(); if (ear != null) ear.destroy(); if (tts != null) tts.shutdown();
    WebView w = web; web = null; if (w != null) { ((FrameLayout) w.getParent()).removeView(w); w.destroy(); }
    super.onDestroy();
  }

  // ---- Permissions ----
  interface Answer { void got(boolean ok); }
  private final List<Answer> micWaiting = new ArrayList<>();
  private Answer nearWaiting;
  private boolean has(String p) { return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED; }
  private void withMic(Answer a) {
    if (has(Manifest.permission.RECORD_AUDIO)) { a.got(true); return; }
    micWaiting.add(a);
    if (micWaiting.size() == 1) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, ASK_MIC);
  }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    if (code == ASK_MIC) { List<Answer> w = new ArrayList<>(micWaiting); micWaiting.clear(); boolean ok = has(Manifest.permission.RECORD_AUDIO); for (Answer a : w) a.got(ok); }
    if (code == ASK_NEAR && nearWaiting != null) { Answer a = nearWaiting; nearWaiting = null; boolean ok = true; for (String x : nearPermissions()) ok &= has(x); a.got(ok); }
  }

  // ---- Listening ----
  private SpeechRecognizer ear;
  private boolean hearing, preferOffline;
  private void sr(String e, Object... more) { Object[] a = new Object[4 + more.length]; a[0] = "t"; a[1] = "sr"; a[2] = "e"; a[3] = e; System.arraycopy(more, 0, a, 4, more.length); tell(a); }
  private void listen(String lang) {
    withMic(ok -> {
      if (!ok) { sr("error", "error", "not-allowed"); sr("end"); return; }
      if (!SpeechRecognizer.isRecognitionAvailable(this)) { sr("error", "error", "no speech service on this phone"); sr("end"); return; }
      if (ear != null) { ear.destroy(); ear = null; }
      ear = SpeechRecognizer.createSpeechRecognizer(this);
      final SpeechRecognizer mine = ear;
      hearing = true;
      ear.setRecognitionListener(new RecognitionListener() {
        private boolean done;
        private void text(Bundle b, boolean last) {
          ArrayList<String> l = b == null ? null : b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
          if (l != null && !l.isEmpty() && !l.get(0).isEmpty()) sr("text", "text", l.get(0), "final", last);
        }
        private void end() { if (done || ear != mine) return; done = true; hearing = false; sr("end"); }
        @Override public void onReadyForSpeech(Bundle b) { if (ear == mine) sr("start"); }
        @Override public void onPartialResults(Bundle b) { if (ear == mine && !done) text(b, false); }
        @Override public void onResults(Bundle b) { if (ear == mine && !done) text(b, true); end(); }
        @Override public void onError(int c) {
          if (done || ear != mine) return;
          String e = c == SpeechRecognizer.ERROR_NO_MATCH || c == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "no-speech"
            : c == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ? "not-allowed"
            : c == SpeechRecognizer.ERROR_NETWORK || c == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || c == SpeechRecognizer.ERROR_SERVER ? "network"
            : c == SpeechRecognizer.ERROR_AUDIO ? "audio-capture"
            : c == 12 || c == 13 ? "language-not-supported" : c == SpeechRecognizer.ERROR_CLIENT ? "aborted" : "code " + c;
          sr("error", "error", e); end();
        }
        @Override public void onBeginningOfSpeech() { } @Override public void onRmsChanged(float v) { } @Override public void onBufferReceived(byte[] b) { }
        @Override public void onEndOfSpeech() { } @Override public void onEvent(int t, Bundle b) { }
      });
      Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang);
      i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
      ConnectivityManager cm = getSystemService(ConnectivityManager.class);
      if (preferOffline || (cm != null && cm.getActiveNetwork() == null)) i.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
      ear.startListening(i);
    });
  }
  private void stopListening() { if (ear != null && hearing) ear.stopListening(); }

  // ---- Voices ----
  private TextToSpeech tts;
  private volatile boolean ttsReady;
  private void startVoices() {
    tts = new TextToSpeech(getApplicationContext(), s -> ttsReady = s == TextToSpeech.SUCCESS);
    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
      @Override public void onStart(String u) { }
      @Override public void onDone(String u) {
        File f = new File(getCacheDir(), u + ".wav");
        try { tell("id", Integer.parseInt(u), "data", Base64.encodeToString(Files.readAllBytes(f.toPath()), Base64.NO_WRAP)); } catch (IOException e) { fail(u); }
        f.delete();
      }
      @SuppressWarnings("deprecation") @Override public void onError(String u) { fail(u); }
      @Override public void onError(String u, int c) { fail(u); }
      private void fail(String u) { tell("id", Integer.parseInt(u), "error", "the phone voice failed"); }
    });
  }
  private static String iso(Locale l) { try { return l.getISO3Language(); } catch (java.util.MissingResourceException e) { return l.getLanguage(); } }

  // ---- Nearby phones ----
  private static final String SERVICE = "app.omnifluent.talk";
  private ConnectionsClient near;
  private final Map<String, String> names = new HashMap<>();
  private String peer;
  private String[] nearPermissions() {
    List<String> p = new ArrayList<>();
    if (Build.VERSION.SDK_INT >= 31) { p.add(Manifest.permission.BLUETOOTH_ADVERTISE); p.add(Manifest.permission.BLUETOOTH_CONNECT); p.add(Manifest.permission.BLUETOOTH_SCAN); }
    if (Build.VERSION.SDK_INT >= 33) p.add(Manifest.permission.NEARBY_WIFI_DEVICES); else p.add(Manifest.permission.ACCESS_FINE_LOCATION);
    return p.toArray(new String[0]);
  }
  private void near(String e, Object... more) { Object[] a = new Object[4 + more.length]; a[0] = "t"; a[1] = "near"; a[2] = "e"; a[3] = e; System.arraycopy(more, 0, a, 4, more.length); tell(a); }
  private String myName = "";
  private void nearStart(String name) {
    myName = name;
    Answer go = ok -> {
      if (!ok) { near("error", "error", "permission"); return; }
      BluetoothManager m = getSystemService(BluetoothManager.class);
      BluetoothAdapter b = m == null ? null : m.getAdapter();
      if (b == null || !b.isEnabled()) { near("error", "error", "bluetooth"); return; }
      nearStop();
      near = Nearby.getConnectionsClient(this);
      near.startAdvertising(myName.getBytes(StandardCharsets.UTF_8), SERVICE, life, new AdvertisingOptions.Builder().setStrategy(Strategy.P2P_POINT_TO_POINT).build()).addOnFailureListener(e -> near("error", "error", "start"));
      near.startDiscovery(SERVICE, new EndpointDiscoveryCallback() {
        @Override public void onEndpointFound(String id, DiscoveredEndpointInfo i) { if (!SERVICE.equals(i.getServiceId())) return; names.put(id, i.getEndpointName()); near("found", "ep", id, "name", i.getEndpointName()); }
        @Override public void onEndpointLost(String id) { near("lost", "ep", id); }
      }, new DiscoveryOptions.Builder().setStrategy(Strategy.P2P_POINT_TO_POINT).build()).addOnFailureListener(e -> near("error", "error", "start"));
    };
    for (String p : nearPermissions()) if (!has(p)) { nearWaiting = go; requestPermissions(nearPermissions(), ASK_NEAR); return; }
    go.got(true);
  }
  private final ConnectionLifecycleCallback life = new ConnectionLifecycleCallback() {
    @Override public void onConnectionInitiated(String id, ConnectionInfo i) {
      if (peer != null) { near.rejectConnection(id); return; }
      names.put(id, i.getEndpointName());
      near("ask", "ep", id, "name", i.getEndpointName(), "code", i.getAuthenticationDigits());
    }
    @Override public void onConnectionResult(String id, ConnectionResolution r) {
      if (near == null) return;
      if (!r.getStatus().isSuccess()) { near("refused", "ep", id); return; }
      peer = id; near.stopDiscovery(); near.stopAdvertising();
      near("open", "ep", id, "name", String.valueOf(names.get(id)));
    }
    @Override public void onDisconnected(String id) { if (id.equals(peer)) peer = null; near("closed", "ep", id); }
  };
  private final PayloadCallback payloads = new PayloadCallback() {
    @Override public void onPayloadReceived(String id, Payload p) { if (id.equals(peer) && p.getType() == Payload.Type.BYTES && p.asBytes() != null) near("data", "ep", id, "data", new String(p.asBytes(), StandardCharsets.UTF_8)); }
    @Override public void onPayloadTransferUpdate(String id, PayloadTransferUpdate u) { }
  };
  private void nearStop() {
    nearWaiting = null; peer = null; names.clear();
    if (near != null) { near.stopAdvertising(); near.stopDiscovery(); near.stopAllEndpoints(); near = null; }
  }

  /** What the page may ask for. Only the app's own pages are ever loaded, so only they can call this. */
  private class Bridge {
    @JavascriptInterface public void listen(String lang) { main.post(() -> MainActivity.this.listen(lang)); }
    @JavascriptInterface public void stopListening() { main.post(MainActivity.this::stopListening); }
    @JavascriptInterface public String voices(String lang) { return voiceNames(lang, false); } // the phone's installed voices for a language, same country first
    @JavascriptInterface public String voicesOnline(String lang) { return voiceNames(lang, true); } // the better ones that need internet
    private String voiceNames(String lang, boolean web) {
      JSONArray a = new JSONArray();
      if (!ttsReady) return a.toString();
      try {
        Locale want = Locale.forLanguageTag(lang);
        List<Voice> l = new ArrayList<>(); Set<Voice> all = tts.getVoices();
        for (Voice v : all == null ? new HashSet<Voice>() : all) if (iso(v.getLocale()).equals(iso(want)) && v.isNetworkConnectionRequired() == web && !(v.getFeatures() != null && v.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED))) l.add(v);
        l.sort((x, y) -> { int c = Boolean.compare(!x.getLocale().getCountry().equals(want.getCountry()), !y.getLocale().getCountry().equals(want.getCountry())); return c != 0 ? c : x.getName().compareTo(y.getName()); });
        for (Voice v : l) a.put(v.getName());
      } catch (RuntimeException ignored) { } // some phone voice engines misbehave here
      return a.toString();
    }
    @JavascriptInterface public void synth(int id, String text, String lang, String voice) {
      main.post(() -> {
        try {
          Voice pick = null;
          for (Voice v : tts.getVoices()) if (v.getName().equals(voice)) pick = v;
          if (pick != null) tts.setVoice(pick); else tts.setLanguage(Locale.forLanguageTag(lang));
          if (tts.synthesizeToFile(text, new Bundle(), new File(getCacheDir(), id + ".wav"), String.valueOf(id)) != TextToSpeech.SUCCESS) throw new IllegalStateException();
        } catch (RuntimeException e) { tell("id", id, "error", "the phone voice failed"); }
      });
    }
    @JavascriptInterface public void openUrl(String u) { main.post(() -> openOutside(Uri.parse(u))); }
    @JavascriptInterface public void share(String t) { main.post(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), null))); }
    @JavascriptInterface public String clipboard() { // only when the person taps Paste
      android.content.ClipboardManager c = getSystemService(android.content.ClipboardManager.class);
      android.content.ClipData d = c == null ? null : c.getPrimaryClip();
      CharSequence t = d == null || d.getItemCount() == 0 ? null : d.getItemAt(0).getText();
      return t == null ? "" : t.toString();
    }
    @SuppressWarnings("deprecation") @JavascriptInterface public void ground(String c) { // the colour behind the system bars
      main.post(() -> {
        if (web == null) return;
        try { int k = Color.parseColor(c); ((View) web.getParent()).setBackgroundColor(k); getWindow().setStatusBarColor(k); getWindow().setNavigationBarColor(k);
          int light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0), now = web.getSystemUiVisibility();
          web.setSystemUiVisibility(Color.luminance(k) > .5f ? now | light : now & ~light); } catch (IllegalArgumentException ignored) { }
      });
    }
    @JavascriptInterface public boolean night() { return (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES; }
    @JavascriptInterface public void preferOffline(boolean on) { main.post(() -> preferOffline = on); }
    @JavascriptInterface public boolean metered() { android.net.ConnectivityManager c = getSystemService(android.net.ConnectivityManager.class); return c == null || c.isActiveNetworkMetered(); }
    @JavascriptInterface public void mlList(int k) { Translate.list((v, e) -> ml(k, "langs", v, e)); }
    @JavascriptInterface public void mlGet(int k, String lang) { Translate.get(lang, (v, e) -> ml(k, "done", v, e)); }
    @JavascriptInterface public void mlDrop(int k, String lang) { Translate.drop(lang, (v, e) -> ml(k, "done", v, e)); }
    @JavascriptInterface public void mlSay(int k, String from, String to, String text) { Translate.say(from, to, text, (v, e) -> ml(k, "text", v, e)); }
    private void ml(int k, String name, String value, String error) { if (error == null) tell("t", "ml", "k", k, name, value); else tell("t", "ml", "k", k, "error", error); }
    @JavascriptInterface public void exit() { main.post(MainActivity.this::finishAndRemoveTask); }
    @JavascriptInterface public boolean bioReady() { return Build.VERSION.SDK_INT >= 28 && Finger.ready(MainActivity.this); }
    @JavascriptInterface public boolean bioStore(String text) { return Build.VERSION.SDK_INT >= 28 && Finger.store(MainActivity.this, text); }
    @JavascriptInterface public void bioForget() { if (Build.VERSION.SDK_INT >= 28) Finger.forget(MainActivity.this); }
    @JavascriptInterface public void bioOpen(String title, String line) { main.post(() -> { if (Build.VERSION.SDK_INT >= 28) Finger.open(MainActivity.this, title, line, (text, error) -> tell("t", "bio", text == null ? "error" : "text", text == null ? error : text)); else tell("t", "bio", "error", "none"); }); }
    @JavascriptInterface public void leave() { main.post(() -> moveTaskToBack(true)); }
    @JavascriptInterface public void nearStart(String name) { main.post(() -> MainActivity.this.nearStart(name)); }
    @JavascriptInterface public void nearStop() { main.post(MainActivity.this::nearStop); }
    @JavascriptInterface public void nearConnect(String id) {
      main.post(() -> { if (near != null) near.requestConnection(myName.getBytes(StandardCharsets.UTF_8), id, life).addOnFailureListener(e -> near("refused", "ep", id)); });
    }
    @JavascriptInterface public void nearAnswer(String id, boolean yes) { main.post(() -> { if (near == null) return; if (yes) near.acceptConnection(id, payloads).addOnFailureListener(e -> near("refused", "ep", id)); else near.rejectConnection(id); }); }
    @JavascriptInterface public boolean nearSend(String t) {
      String to = peer; ConnectionsClient n = near; if (to == null || n == null) return false;
      n.sendPayload(to, Payload.fromBytes(t.getBytes(StandardCharsets.UTF_8))); return true;
    }
  }
}
