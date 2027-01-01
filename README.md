# GeoLingo
Voice translator

Voice translator for Android, with a web version. Create an account, save your mother tongue and voice, then talk:

- **One phone:** pass it back and forth.
- **Online:** connect to another account by its ID.
- **Nearby:** phone to phone over Bluetooth, without internet (Android app only).

Android app: https://github.com/retailscientist88/omni-fluent/releases/latest/download/geolingo.apk

Web version: https://retailscientist88.github.io/omni-fluent/ (Chrome recommended).

- **Translation** is online first, with the downloaded language packs as the offline backup.
- **Smart mode:** with the user's own Gemini API key, the recording itself goes to Google's Gemini, which hears tone as well as words. The key stays in that browser and must never be added to this repository.
- Without a key, online translation uses MyMemory.
- **Engine:** Mozilla's Bergamot translator, in `engine/` (MPL-2.0, see `engine/LICENSE`), from https://github.com/mozilla/translate
- **Language packs:** Firefox Translations models (MPL-2.0), from a fixed revision of https://huggingface.co/midudev/firefox-translations
- **Online only:** Punjabi, Filipino and Swahili have no pack yet and use MyMemory.
- **Google's translator:** where Chrome has its built-in Translator API, the app uses that first.
- **Voices:** Supertonic 3 by Supertone Inc. (OpenRAIL-M, use restrictions apply), from https://huggingface.co/open-world-group/Supertonic-3-ONNX, run with Transformers.js. Speech is computer-generated. Other languages use the phone's voices.
- **Mandarin voices:** Piper, packaged by sherpa-onnx. Chaowen: CC0 recordings. Xiao Ya: recordings for non-commercial use only.
- **Small voices:** Meta MMS-TTS (CC-BY-NC 4.0, non-commercial use only), one per language, from the repositories listed in `engine/voice-lite.js`.
- **Listening** uses the browser's speech recognition.

- **Accounts and online messages** are in Supabase (see `supabase/`). Only the public key is in the code; database rules protect the data. Voice recordings are never stored, only the measured pitch and chosen voice. Messages are kept for 30 days.
- **Android app:** `android/` wraps the same pages and adds the phone's voices, its speech recognition and Google's Nearby Connections. `.github/workflows/android.yml` builds and releases it after each change.
- **Lettering:** Manrope and Inter (SIL Open Font License 1.1), Latin subsets in `manrope.woff` and `inter.woff`.
