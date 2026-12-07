import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
const THREE_URL = pathToFileURL(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'live', 'vendor', 'three.module.min.js')).href;
export async function resolve(spec, ctx, next) { if (spec === 'three') return { url: THREE_URL, shortCircuit: true }; return next(spec, ctx); }
