/* eslint-disable no-null/no-null -- the mock mirrors a JSON API where null is a meaningful value */
// A local stand-in for the feed server: the feed API on made-up data (data.mjs) and static files.
// `startMockServer({ port, mounts: { '/': dir } })`;
// run directly: `node dev/feed-mock/server.mjs 8099 dist-feed`.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

import { commentsFor, picture, POSTS } from './data.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
};

function page(list, url) {
  const limit = Math.min(50, Number(url.searchParams.get('limit')) || 12);
  const offset = Number(url.searchParams.get('cursor')) || 0;
  const items = list.slice(offset, offset + limit);
  const next = offset + limit < list.length ? String(offset + limit) : null;
  return { items, next_cursor: next };
}

const GUEST = {
  kind: 'guest',
  text: 'Откройте ленту в Telegram, чтобы видеть посты каналов, на которые вы подписаны в Телёнке',
};
const NO_FOLLOWS = {
  kind: 'no_follows',
  text: 'Вы пока ни на кого не подписаны. Нажмите «Подписаться» у поста во вкладке «Для вас»',
};

function readJson(req) {
  return new Promise((ok) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        ok(JSON.parse(body || '{}'));
      } catch {
        ok({});
      }
    });
  });
}

/**
 * As telenok/server answers: `signedIn` lets any initData in (a token), and the reader follows
 * `follows` (author ids); subscribe/unsubscribe signals in POST /v1/events change the list.
 * Without `signedIn` everyone is a guest: «Подписки» is empty with the reason.
 */
export function startMockServer({
  port, mounts = {}, subscriptions = true, signedIn = false, follows = ['1', '4', '6'],
}) {
  const following = new Set(follows);
  const withFollow = (p) => ({ ...p, following: signedIn && following.has(p.author.id) });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const json = (status, body) => {
      res.writeHead(status, {
        'content-type': 'application/json',
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
      });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'OPTIONS') return json(204, {});
    const p = url.pathname;
    const isAuthed = signedIn && /^Bearer /.test(req.headers.authorization || '');
    if (p === '/v1/feed') return json(200, page(POSTS.map(withFollow), url));
    if (p === '/v1/feed/subscriptions') {
      if (!subscriptions) return json(404, { error: 'not_found', message: '' });
      if (!isAuthed) return json(200, { items: [], next_cursor: null, empty: GUEST });
      if (!following.size) return json(200, { items: [], next_cursor: null, empty: NO_FOLLOWS });
      const list = POSTS.filter((x) => following.has(x.author.id))
        .sort((a, b) => b.published_at.localeCompare(a.published_at))
        .map((x) => ({ ...x, following: true, reason: { kind: 'subscription', text: 'Вы подписаны' } }));
      return json(200, page(list, url));
    }
    let m = /^\/v1\/posts\/([^/]+)\/comments$/.exec(p);
    if (m) return json(200, commentsFor(m[1], true));
    if (p === '/v1/auth/telegram' && signedIn && req.method === 'POST') {
      return json(200, { token: 'mock', expires_in: 3600 });
    }
    if (p === '/v1/events' && isAuthed && req.method === 'POST') {
      const { events = [] } = await readJson(req);
      events.forEach((e) => {
        const post = POSTS.find((x) => x.id === e.event?.post_id);
        if (!post || e.type !== 'signal') return;
        if (e.event.kind === 'subscribe') following.add(post.author.id);
        if (e.event.kind === 'unsubscribe') following.delete(post.author.id);
      });
      return json(200, { accepted: events.length, rejected: 0 });
    }
    if (p === '/v1/me/posts' && isAuthed) return json(200, { items: [] });
    if (p === '/v1/auth/telegram' || p === '/v1/me/posts' || p === '/v1/events') {
      return json(401, { error: 'unauthorized', message: 'Нужен вход' });
    }
    if (p.startsWith('/mock/img/')) {
      const svg = picture(p);
      if (!svg) return json(404, {});
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=3600' });
      return res.end(svg);
    }
    if (p.startsWith('/v1/')) return json(404, { error: 'not_found', message: '' });
    for (const [prefix, dir] of Object.entries(mounts).sort((a, b) => b[0].length - a[0].length)) {
      if (!p.startsWith(prefix)) continue;
      let rel = p.slice(prefix.length) || 'index.html';
      if (rel.endsWith('/')) rel += 'index.html';
      const file = normalize(join(dir, rel));
      if (!file.startsWith(normalize(dir)) || !existsSync(file) || !statSync(file).isFile()) continue;
      res.writeHead(200, {
        'content-type': TYPES[extname(file)] || 'application/octet-stream',
        'cache-control': 'no-cache',
      });
      return createReadStream(file).pipe(res);
    }
    res.writeHead(404);
    return res.end();
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok(server)));
}

if (process.argv[1] && process.argv[1].endsWith('server.mjs')) {
  const [port = '8099', dir = 'dist-feed', who = ''] = process.argv.slice(2);
  await startMockServer({ port: Number(port), mounts: { '/': dir }, signedIn: who === 'reader' });
  // eslint-disable-next-line no-console
  console.log(`feed mock on http://127.0.0.1:${port}/`);
}
