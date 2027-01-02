package app.omnifluent;

import com.google.mlkit.common.model.DownloadConditions;
import com.google.mlkit.common.model.RemoteModelManager;
import com.google.mlkit.nl.translate.TranslateLanguage;
import com.google.mlkit.nl.translate.TranslateRemoteModel;
import com.google.mlkit.nl.translate.Translation;
import com.google.mlkit.nl.translate.Translator;
import com.google.mlkit.nl.translate.TranslatorOptions;

import java.util.LinkedHashMap;
import java.util.Map;

/** Google's on-device translator (ML Kit). Free, and nothing that is said leaves the phone. */
final class Translate {
  interface Answer { void got(String value, String error); }
  private Translate() { }
  // A few pairs stay open, so the next sentence is quick
  private static final Map<String, Translator> OPEN = new LinkedHashMap<String, Translator>(8, .75f, true) {
    @Override protected boolean removeEldestEntry(Map.Entry<String, Translator> e) { if (size() <= 4) return false; e.getValue().close(); return true; }
  };
  private static String why(Exception e) { return e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage(); }
  private static TranslateRemoteModel model(String lang) {
    String l = TranslateLanguage.fromLanguageTag(lang);
    return l == null ? null : new TranslateRemoteModel.Builder(l).build();
  }

  static void list(Answer a) {
    try {
      RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel.class).addOnSuccessListener(all -> {
        StringBuilder s = new StringBuilder(); for (TranslateRemoteModel m : all) s.append(m.getLanguage()).append(' '); a.got(s.toString().trim(), null);
      }).addOnFailureListener(e -> a.got(null, why(e)));
    } catch (Exception e) { a.got(null, why(e)); }
  }
  static void get(String lang, Answer a) {
    try {
      TranslateRemoteModel m = model(lang); if (m == null) { a.got(null, "unsupported"); return; }
      RemoteModelManager.getInstance().download(m, new DownloadConditions.Builder().build()).addOnSuccessListener(x -> a.got("1", null)).addOnFailureListener(e -> a.got(null, why(e)));
    } catch (Exception e) { a.got(null, why(e)); }
  }
  static void drop(String lang, Answer a) {
    try {
      TranslateRemoteModel m = model(lang); if (m == null) { a.got("1", null); return; }
      RemoteModelManager.getInstance().deleteDownloadedModel(m).addOnSuccessListener(x -> a.got("1", null)).addOnFailureListener(e -> a.got(null, why(e)));
    } catch (Exception e) { a.got(null, why(e)); }
  }
  static synchronized void say(String from, String to, String text, Answer a) {
    try {
      String f = TranslateLanguage.fromLanguageTag(from), t = TranslateLanguage.fromLanguageTag(to);
      if (f == null || t == null) { a.got(null, "unsupported"); return; }
      Translator tr = OPEN.get(f + ">" + t);
      if (tr == null) { tr = Translation.getClient(new TranslatorOptions.Builder().setSourceLanguage(f).setTargetLanguage(t).build()); OPEN.put(f + ">" + t, tr); }
      tr.translate(text).addOnSuccessListener(out -> a.got(out, null)).addOnFailureListener(e -> a.got(null, why(e)));
    } catch (Exception e) { a.got(null, why(e)); }
  }
}
