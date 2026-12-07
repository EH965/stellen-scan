// Der Hintergrund-Worker der Karte (MapLibre) muss als eigene Datei ausgeliefert werden;
// der Bundler packt ihn nicht mit. Läuft vor dev und build, damit die Kopie zur installierten Version passt.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public/vendor', { recursive: true });
copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs', 'public/vendor/maplibre-gl-worker.mjs');
