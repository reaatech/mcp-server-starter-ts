import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const scratch = process.env.RUNNER_TEMP ?? path.resolve(root, '..', '.work');
await mkdir(scratch, { recursive: true });
const temporary = await mkdtemp(path.join(scratch, 'mcp-server-starter-packed-'));
const packages = [
  '@reaatech/mcp-server-auth',
  '@reaatech/mcp-server-core',
  '@reaatech/mcp-server-engine',
  '@reaatech/mcp-server-observability',
  '@reaatech/mcp-server-tools',
  '@reaatech/mcp-server-transport',
];
const run = (command, args, options = {}) =>
  execFileSync(command, args, { encoding: 'utf8', ...options });

try {
  for (const name of packages) {
    run('pnpm', ['--filter', name, 'pack', '--pack-destination', temporary], {
      cwd: root,
      stdio: 'inherit',
    });
  }
  const archives = (await readdir(temporary))
    .filter((file) => file.endsWith('.tgz'))
    .map((file) => path.join(temporary, file));
  assert.equal(archives.length, packages.length);

  const consumer = path.join(temporary, 'consumer');
  await mkdir(consumer);
  await writeFile(
    path.join(consumer, 'package.json'),
    JSON.stringify({ private: true, type: 'module' }),
  );
  run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', ...archives], {
    cwd: consumer,
    stdio: 'inherit',
  });

  await writeFile(
    path.join(consumer, 'esm.mjs'),
    `import assert from 'node:assert/strict';
const names = ${JSON.stringify(packages)};
const modules = await Promise.all(names.map((name) => import(name)));
assert.equal(modules.length, 6);
for (const module of modules) assert.equal(Object.keys(module).length > 0, true);
process.env.NODE_ENV = 'test';
process.env.HOST = '127.0.0.1';
modules[1].resetEnvConfigCache();
assert.equal(modules[1].getEnvConfig().HOST, '127.0.0.1');
assert.equal(typeof modules[0].authMiddleware, 'function');
assert.equal(typeof modules[2].createMcpServer, 'function');
assert.equal(typeof modules[4].defineTool, 'function');
assert.equal(typeof modules[5].mountStreamableHTTP, 'function');
console.log('esm ok');
`,
  );
  run('node', ['esm.mjs'], { cwd: consumer, stdio: 'inherit' });

  await writeFile(
    path.join(consumer, 'cjs.cjs'),
    `const assert = require('node:assert/strict');
const names = ${JSON.stringify(packages)};
const modules = names.map((name) => require(name));
assert.equal(modules.length, 6);
for (const module of modules) assert.equal(Object.keys(module).length > 0, true);
assert.equal(typeof modules[2].createApp, 'function');
assert.equal(typeof modules[3].logger.child, 'function');
assert.equal(typeof modules[4].registerTool, 'function');
console.log('cjs ok');
`,
  );
  run('node', ['cjs.cjs'], { cwd: consumer, stdio: 'inherit' });

  await writeFile(
    path.join(consumer, 'types.ts'),
    `import { authMiddleware } from '@reaatech/mcp-server-auth';
import { getEnvConfig, type EnvConfig, type RequestContext } from '@reaatech/mcp-server-core';
import { createApp, createMcpServer } from '@reaatech/mcp-server-engine';
import { logger } from '@reaatech/mcp-server-observability';
import { defineTool, type ToolDefinition } from '@reaatech/mcp-server-tools';
import { mountStreamableHTTP, mountSSE } from '@reaatech/mcp-server-transport';
const config: EnvConfig = getEnvConfig();
const context: RequestContext = { requestId: 'req-1' };
void config; void context; void authMiddleware; void createApp; void createMcpServer; void logger;
void defineTool; void mountStreamableHTTP; void mountSSE;
const tool = null as unknown as ToolDefinition;
void tool;
`,
  );
  run(
    'pnpm',
    [
      'exec',
      'tsc',
      '--ignoreConfig',
      '--noEmit',
      '--strict',
      '--skipLibCheck',
      '--module',
      'nodenext',
      '--moduleResolution',
      'nodenext',
      '--target',
      'es2022',
      path.join(consumer, 'types.ts'),
    ],
    { cwd: root, stdio: 'inherit' },
  );
  console.log('types ok');
  console.log('Packed packages verified.');
} finally {
  await rm(temporary, { recursive: true, force: true });
}
