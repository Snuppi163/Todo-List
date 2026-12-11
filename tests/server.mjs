import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? '127.0.0.1';
const contentTypes = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8',
};
const base = new URL('../', import.meta.url);

createServer(async (request, response) => {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  const path = pathname === '/' ? 'index.html' : pathname.slice(1);
  const type = contentTypes[path.split('.').at(-1)];

  if (!type || !/^(?:index\.html|(?:assets|src)\/[a-z\d][a-z\d.-]+)$/i.test(path)) {
    response.writeHead(404).end('File not found');
    return;
  }

  try {
    const body = await readFile(new URL(path, base));
    response.writeHead(200, { 'Content-Type': type });
    response.end(body);
  } catch {
    response.writeHead(404).end('File not found');
  }
}).listen(port, host, () => console.log(`Ритм — http://${host}:${port}/`));
