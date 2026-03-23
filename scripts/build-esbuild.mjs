#!/usr/bin/env node
import * as esbuild from 'esbuild';
import { mkdirSync, existsSync } from 'fs';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = dirname(__dirname);

const outDir = `${rootDir}/build`;
if (!existsSync(outDir)) {
  mkdirSync(outDir, { recursive: true });
}

await esbuild.build({
  entryPoints: [
    `${rootDir}/src/index.ts`,
    `${rootDir}/src/http-server.ts`,
  ],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  outdir: outDir,
  external: [
    'dotenv',
    '@modelcontextprotocol/sdk',
    '@vercel/kv',
    '@vercel/mcp-adapter',
    'jose',
    'node-fetch',
    'redis',
    'zod',
  ],
});
