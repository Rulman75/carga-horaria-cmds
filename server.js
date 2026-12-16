#!/usr/bin/env node
// Launcher en la raíz del proyecto para que PM2 lea la versión de ./package.json (v1.3.x)
const port = process.env.PORT || '3009';
const host = process.env.HOSTNAME || '127.0.0.1';
process.argv = [process.argv[0], __filename, 'start', '-p', port, '-H', host];
require('./node_modules/next/dist/bin/next');
