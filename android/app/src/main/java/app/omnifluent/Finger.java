package app.omnifluent;

import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.MGF1ParameterSpec;
import java.security.spec.X509EncodedKeySpec;

import javax.crypto.Cipher;
import javax.crypto.spec.OAEPParameterSpec;
import javax.crypto.spec.PSource;

/** Seals the sign-in so that only a fingerprint (or strong face unlock) on this phone can open it. Anyone may seal; only the phone's secure hardware, after a match, can open. */
@TargetApi(28)
final class Finger {
  interface Answer { void got(String text, String error); }
  private static final String KEY = "geolingo-sign-in", WAY = "RSA/ECB/OAEPWithSHA-256AndMGF1Padding";
  private static final OAEPParameterSpec PAD = new OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT);
  private Finger() { }

  private static SharedPreferences box(Context c) { return c.getSharedPreferences("finger", Context.MODE_PRIVATE); }
  private static KeyStore keys() throws Exception { KeyStore k = KeyStore.getInstance("AndroidKeyStore"); k.load(null); return k; }

  static boolean ready(Context c) {
    if (Build.VERSION.SDK_INT >= 30) return c.getSystemService(BiometricManager.class).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
    if (Build.VERSION.SDK_INT == 29) return c.getSystemService(BiometricManager.class).canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS;
    return c.getPackageManager().hasSystemFeature(PackageManager.FEATURE_FINGERPRINT);
  }

  static boolean store(Context c, String text) {
    try {
      KeyStore k = keys();
      if (!k.containsAlias(KEY)) {
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_DECRYPT).setKeySize(2048)
          .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
          .setUserAuthenticationRequired(true).setInvalidatedByBiometricEnrollment(true);
        if (Build.VERSION.SDK_INT >= 30) b.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);
        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, "AndroidKeyStore");
        g.initialize(b.build()); g.generateKeyPair();
      }
      PublicKey open = KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(k.getCertificate(KEY).getPublicKey().getEncoded()));
      Cipher x = Cipher.getInstance(WAY); x.init(Cipher.ENCRYPT_MODE, open, PAD);
      return box(c).edit().putString("sealed", Base64.encodeToString(x.doFinal(text.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP)).commit();
    } catch (Exception e) { return false; } // the page then turns fingerprint sign-in off
  }

  static void forget(Context c) { box(c).edit().clear().commit(); try { keys().deleteEntry(KEY); } catch (Exception ignored) { } }

  static void open(Activity a, String title, String line, Answer answer) {
    String sealed = box(a).getString("sealed", null);
    try {
      PrivateKey key = (PrivateKey) keys().getKey(KEY, null);
      if (sealed == null || key == null) { forget(a); answer.got(null, "gone"); return; }
      Cipher x = Cipher.getInstance(WAY); x.init(Cipher.DECRYPT_MODE, key, PAD);
      BiometricPrompt.Builder b = new BiometricPrompt.Builder(a).setTitle(title).setSubtitle(line).setNegativeButton("Use password", a.getMainExecutor(), (d, w) -> answer.got(null, ""));
      if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
      b.build().authenticate(new BiometricPrompt.CryptoObject(x), new CancellationSignal(), a.getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
        @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
          try { answer.got(new String(r.getCryptoObject().getCipher().doFinal(Base64.decode(sealed, Base64.NO_WRAP)), StandardCharsets.UTF_8), null); } catch (Exception e) { answer.got(null, "failed"); }
        }
        @Override public void onAuthenticationError(int code, CharSequence why) { answer.got(null, code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED ? "" : "failed"); }
      });
    } catch (KeyPermanentlyInvalidatedException e) { forget(a); answer.got(null, "gone"); } catch (Exception e) { answer.got(null, "failed"); }
  }
}
