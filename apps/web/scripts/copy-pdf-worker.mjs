import { copyFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(scriptDirectory, '..');
const workerSource = require.resolve('pdfjs-dist/build/pdf.worker.min.mjs');
const publicDirectory = resolve(appRoot, 'public');
const workerDestination = resolve(publicDirectory, 'pdf.worker.min.mjs');

await mkdir(publicDirectory, { recursive: true });
await copyFile(workerSource, workerDestination);
console.log('Copied PDF.js worker to public/pdf.worker.min.mjs');
