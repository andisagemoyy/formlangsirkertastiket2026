// Fungsi Netlify: sinkron Mode Pengembang antar-PC. Lihat netlify/devmode-core.mjs.
import { getStore } from '@netlify/blobs';
import { handle } from '../devmode-core.mjs';

export default async req => handle(req, getStore({ name: 'mode-pengembang', consistency: 'strong' }));

export const config = { path: '/api/devmode' };
