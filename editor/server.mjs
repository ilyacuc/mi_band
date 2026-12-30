import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverProjects, EditorProject } from './project.mjs';

const { transformSync } = createRequire(new URL('../.toolkit/package.json', import.meta.url))('esbuild');
const editorDir = path.dirname(fileURLToPath(import.meta.url));
const projectsDir = path.join(path.dirname(editorDir), 'projects');
const port = Number(process.env.WATCH_FACE_EDITOR_PORT ?? process.env.SYNTHWAVE_EDITOR_PORT ?? 8765);
const url = `http://127.0.0.1:${port}`;
const simulator = transformSync(await readFile(new URL('../.toolkit/core/simulator.ts', import.meta.url), 'utf8'), { loader: 'ts', format: 'esm' }).code;
const sessions = new Map();
let descriptors = await discoverProjects(projectsDir);

async function projectSession(id) {
  if (!descriptors.some((project) => project.id === id)) descriptors = await discoverProjects(projectsDir);
  const descriptor = descriptors.find((project) => project.id === id);
  if (!descriptor) return undefined;
  if (!sessions.has(id)) sessions.set(id, new EditorProject(descriptor));
  return sessions.get(id);
}

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 65536) throw new Error('Request too large');
  }
  return JSON.parse(body);
}

const staticFiles = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']],
  ['/model.mjs', ['model.mjs', 'text/javascript; charset=utf-8']],
  ['/step-progress.mjs', ['../step-progress.mjs', 'text/javascript; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
]);

const server = http.createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, url).pathname;
    if (request.method === 'GET' && pathname === '/api/projects') {
      descriptors = await discoverProjects(projectsDir);
      return sendJson(response, 200, descriptors.map(({ id, name }) => ({ id, name })));
    }
    const route = /^\/api\/projects\/([a-zA-Z0-9_-]+)(?:\/(.*))?$/.exec(pathname);
    if (route) {
      const project = await projectSession(route[1]);
      if (!project) return sendJson(response, 404, { error: 'Проект не найден' });
      const action = route[2] ?? '';
      if (request.method === 'GET' && !action) return sendJson(response, 200, await project.payload());
      if (request.method === 'POST' && action === 'save') {
        if (request.headers.origin && request.headers.origin !== url && request.headers.origin !== `http://localhost:${port}`) return sendJson(response, 403, { error: 'Invalid origin' });
        if (!request.headers['content-type']?.startsWith('application/json')) return sendJson(response, 415, { error: 'Expected JSON' });
        return sendJson(response, 200, await project.save(await readJson(request)));
      }
      if (request.method === 'GET' && action.startsWith('asset/')) {
        const reference = decodeURIComponent(action.slice('asset/'.length));
        const content = await project.asset(reference);
        if (!content) return sendJson(response, 404, { error: 'Asset not found' });
        response.writeHead(200, { 'Content-Type': reference.endsWith('.svg') ? 'image/svg+xml' : 'image/png', 'Cache-Control': 'no-cache' });
        return response.end(content);
      }
      if (request.method === 'GET' && ['download/face', 'download/bin'].includes(action)) {
        const { name, content } = await project.download(action.split('/')[1]);
        response.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' });
        return response.end(content);
      }
      return sendJson(response, 404, { error: 'Not found' });
    }
    if (request.method !== 'GET') return sendJson(response, 405, { error: 'Method not allowed' });
    if (pathname === '/simulator.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      return response.end(simulator);
    }
    const file = staticFiles.get(pathname);
    if (!file) return sendJson(response, 404, { error: 'Not found' });
    const content = await readFile(path.join(editorDir, file[0]));
    response.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' });
    response.end(content);
  } catch (error) {
    console.error(error.message);
    sendJson(response, 400, { error: error.message });
  }
});

function openBrowser() {
  if (process.platform === 'win32') spawn('cmd.exe', ['/c', 'start', '', url], { windowsHide: true, stdio: 'ignore' }).unref();
}

server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE' && process.argv.includes('--open')) {
    try {
      const existing = await fetch(`${url}/api/projects`);
      if (existing.ok && Array.isArray(await existing.json())) { openBrowser(); return; }
    } catch { /* report the unavailable port below */ }
  }
  console.error(error.message);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Watch face editor: ${url}`);
  if (process.argv.includes('--open')) openBrowser();
});
