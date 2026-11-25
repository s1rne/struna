import { copyFileSync, cpSync, mkdirSync } from 'node:fs';

const pkg = new URL('../node_modules/@mediapipe/tasks-vision/', import.meta.url);
const to = new URL('../public/wasm/', import.meta.url);
mkdirSync(to, { recursive: true });
cpSync(new URL('wasm/', pkg), to, { recursive: true });
// Сборка CommonJS нужна фоновому потоку распознавания: он подключает ее через importScripts.
// Расширение .js обязательно: Android-приложение отдает .cjs с неверным типом, и importScripts его отвергает.
copyFileSync(new URL('vision_bundle.cjs', pkg), new URL('vision_bundle.js', to));
