# omni-fluent
Voice translator

Two-way voice translator for the browser. Tap a mic, speak, and hear it in the other language.

Live at https://retailscientist88.github.io/omni-fluent/ (Chrome recommended).

- **Translation** is online first, with the downloaded language packs as the offline backup.
- **Smart mode:** with the user's own Gemini API key, the recording itself goes to Google's Gemini, which hears tone as well as words. The key stays in that browser and must never be added to this repository.
- Without a key, online translation uses MyMemory.
- **Engine:** Mozilla's Bergamot translator, in `engine/` (MPL-2.0, see `engine/LICENSE`), from https://github.com/mozilla/translate
- **Language packs:** Firefox Translations models (MPL-2.0), from a fixed revision of https://huggingface.co/midudev/firefox-translations
- **Online only:** Punjabi, Filipino and Swahili have no pack yet and use MyMemory.
- **Google's translator:** where Chrome has its built-in Translator API, the app uses that first.
- **Voices:** Supertonic 3 by Supertone Inc. (OpenRAIL-M, use restrictions apply), from https://huggingface.co/open-world-group/Supertonic-3-ONNX, run with Transformers.js. Speech is computer-generated. Other languages use the phone's voices.
- **Small voices:** Meta MMS-TTS (CC-BY-NC 4.0, non-commercial use only), one per language, from the repositories listed in `engine/voice-lite.js`.
- **Listening** uses the browser's speech recognition.
