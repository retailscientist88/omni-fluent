# omni-fluent
Voice translator

Two-way voice translator for the browser. Tap a mic, speak, and hear it in the other language.

Live at https://retailscientist88.github.io/omni-fluent/ (Chrome recommended).

- **Translation** runs on the device. Each language is downloaded once and kept in the browser's storage.
- **Engine:** Mozilla's Bergamot translator, in `engine/` (MPL-2.0, see `engine/LICENSE`), from https://github.com/mozilla/translate
- **Language packs:** Firefox Translations models (MPL-2.0), from a fixed revision of https://huggingface.co/midudev/firefox-translations
- **Online only:** Punjabi, Filipino and Swahili have no pack yet and use MyMemory.
- **Listening and speaking** use the browser's speech recognition and the phone's voices.
