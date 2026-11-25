# Struna

**English** · [Русский](README.ru.md)

An instrument you build yourself. Stretch strings with your fingers on the screen or with your hands in the air in front of the camera. Length sets the note, and every string can have its own sound, including one you record with the microphone.

Web version: https://s1rne.github.io/struna/ · Android: Google Play (coming soon)

## Features

- **Build and Play modes.** Strings are created, stretched and moved only in Build mode. In Play mode fingers only play, so fingerpicking never spawns stray strings.
- **Hands in the air.** MediaPipe Gesture Recognizer on device. Pinch both hands to stretch a string, run a finger through it to play. Hold ✌ to switch modes, hold 👍 to start recording.
- **Touch.** Tap a string, swipe across for a strum, multi-touch chords.
- **9 instruments on 3 sound engines:** physical plucked string (nylon, steel, harp, bass, sitar, koto), modal (kalimba, bell), subtractive synth pluck. Plus your own sounds from the mic or a file, with automatic trimming and root note detection.
- **Presets and songs.** Guitar, harp, kalimba, bass and melody. Six public domain melodies with the next string highlighted.
- **Video.** 9:16 MP4 with sound straight from the app, camera looks (Night, Film, Neon, Clean), share or save to gallery.
- **Instrument links.** A link opens the same instrument in the app or in the browser.

## Running

```sh
npm install
npm run dev            # http://localhost:5190
npm run build          # static web build in dist/
npx cap sync android   # copy the build into the Android project
cd android && ./gradlew bundleRelease   # signed AAB, needs android/keystore.properties
```

The camera works only on `localhost` or over HTTPS.

## Stack

TypeScript, Vite, Preact with signals, WebGL2, AudioWorklet, MediaPipe Tasks Vision, Capacitor 8 for Android (target API 36). Nothing leaves the device: no accounts, no analytics.

```
src/
  core/       strings, notes, scales, gestures, presets, songs, share codes
  audio/      engine, voice worklet, instruments, own sounds library
  vision/     hand and gesture tracker, One Euro smoothing
  input/      touch and mouse
  render/     WebGL frame and 2D overlay
  record/     video recording
  platform/   Android and browser differences
  ui/         Preact screens and sheets
android/      Capacitor project, gallery saving plugin
docs/         product and marketing
store/        Google Play listing, forms, release guide, graphics
```
