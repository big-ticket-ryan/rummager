// The browser map runs its worker from a separate file, which has to be served next to the app.
import { copyFileSync, mkdirSync } from 'node:fs';

mkdirSync('public', { recursive: true });
copyFileSync('node_modules/maplibre-gl/dist/maplibre-gl-csp-worker.js', 'public/maplibre-gl-csp-worker.js');
