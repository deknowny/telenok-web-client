import { Mutex } from 'async-mutex';

import { concat } from '../../../util/encoding/buffer';

const closeError = new Error('WebSocket was closed');
const CONNECTION_TIMEOUT = 3000;
const MAX_TIMEOUT = 30000;

// Телёнок: MTProto goes through our relay first (wss://edge.telenok.me/apiws…), Telegram's own web DCs
// are the fallback. A DC whose relay failed is tried directly for a while, then the relay again.
const IS_EDGE_ENABLED = import.meta.env.TG_TELENOK_WS_EDGE === '1';
const EDGE_ORIGIN = 'wss://edge.telenok.me';
const EDGE_TIMEOUT = 4000;
const EDGE_DOWN_MS = 5 * 60 * 1000;
/** A relay session dropping (1006/1011) this soon after opening counts against the relay. */
const EDGE_EARLY_DROP_MS = 15000;
const EDGE_EARLY_DROPS = 2;
const RE_WEB_DC = /^zws([1-5])(-1)?\.web\.telegram\.org$/;

const edgeDownUntil = new Map<string, number>();
const edgeEarlyDrops = new Map<string, number>();

/** The relay's address for a web DC (`zws2-1.web.telegram.org`, premium → `/apiws_premium/2-1`). */
export function getEdgeLink(ip: string, isTestServer: boolean, isPremium: boolean) {
  if (!IS_EDGE_ENABLED || isTestServer) return undefined;
  const match = ip.match(RE_WEB_DC);
  if (!match) return undefined;
  const key = `${match[1]}${match[2] || ''}${isPremium ? 'p' : ''}`;
  return { key, url: `${EDGE_ORIGIN}/apiws${isPremium ? '_premium' : ''}/${match[1]}${match[2] || ''}` };
}

export function isEdgeDown(key: string, now = Date.now()) {
  return (edgeDownUntil.get(key) || 0) > now;
}

export function markEdgeDown(key: string, now = Date.now()) {
  edgeDownUntil.set(key, now + EDGE_DOWN_MS);
  edgeEarlyDrops.delete(key);
}

/** Opens a socket; rejects on an error, a close or the timeout before it opens. */
function openSocket(url: string, timeoutMs: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url, 'binary');
    socket.binaryType = 'arraybuffer';
    let isSettled = false;
    const cleanup = () => {
      isSettled = true;
      clearTimeout(timer);
    };
    const timer = setTimeout(() => {
      cleanup();
      socket.close();
      reject(new Error('relay timeout'));
    }, timeoutMs);
    // The handlers are replaced by adopt() on success; after settling they do nothing
    socket.onopen = () => {
      if (isSettled) return;
      cleanup();
      resolve(socket);
    };
    socket.onerror = () => {
      if (isSettled) return;
      cleanup();
      reject(new Error('relay error'));
    };
    socket.onclose = () => {
      if (isSettled) return;
      cleanup();
      reject(new Error('relay closed'));
    };
  });
}

export default class PromisedWebSockets {
  private readonly mutex = new Mutex();

  private closed: boolean;

  private timeout: number;

  private stream: Uint8Array;

  private canRead?: boolean | Promise<boolean>;

  private resolveRead: ((value?: any) => void) | undefined;

  private client: WebSocket | undefined;

  private website?: string;

  private disconnectedCallback: () => void;

  constructor(disconnectedCallback: () => void) {
    this.client = undefined;
    this.closed = true;
    this.stream = new Uint8Array(0);
    this.disconnectedCallback = disconnectedCallback;
    this.timeout = CONNECTION_TIMEOUT;
  }

  async readExactly(number: number) {
    let readData = new Uint8Array(0);

    while (true) {
      const thisTime = await this.read(number);
      readData = concat(readData, thisTime);
      number -= thisTime.length;
      if (!number) {
        return readData;
      }
    }
  }

  async read(number: number) {
    if (this.closed) {
      throw closeError;
    }
    await this.canRead;
    if (this.closed) {
      throw closeError;
    }
    const toReturn = this.stream.slice(0, number);
    this.stream = this.stream.slice(number);
    if (this.stream.length === 0) {
      this.canRead = new Promise((resolve) => {
        this.resolveRead = resolve;
      });
    }

    return toReturn;
  }

  async readAll() {
    if (this.closed || !await this.canRead) {
      throw closeError;
    }
    const toReturn = this.stream;
    this.stream = new Uint8Array(0);
    this.canRead = new Promise((resolve) => {
      this.resolveRead = resolve;
    });

    return toReturn;
  }

  getWebSocketLink(ip: string, port: number, isTestServer?: boolean, isPremium?: boolean) {
    if (port === 443) {
      return `wss://${ip}:${port}/apiws${isTestServer ? '_test' : ''}${isPremium ? '_premium' : ''}`;
    } else {
      return `ws://${ip}:${port}/apiws${isTestServer ? '_test' : ''}${isPremium ? '_premium' : ''}`;
    }
  }

  connect(port: number, ip: string, isTestServer = false, isPremium = false): Promise<unknown> {
    const edge = getEdgeLink(ip, isTestServer, isPremium);
    if (!edge || isEdgeDown(edge.key)) return this.connectDirect(port, ip, isTestServer, isPremium);
    return openSocket(edge.url, EDGE_TIMEOUT).then(
      (socket) => this.adopt(socket, edge.url, edge.key),
      () => {
        markEdgeDown(edge.key);
        return this.connectDirect(port, ip, isTestServer, isPremium);
      },
    );
  }

  /** A relay socket already open: the same handling as a direct one. */
  private adopt(socket: WebSocket, url: string, key: string) {
    this.stream = new Uint8Array(0);
    this.canRead = new Promise((resolve) => {
      this.resolveRead = resolve;
    });
    this.closed = false;
    this.website = url;
    this.client = socket;
    const openedAt = Date.now();
    socket.onerror = (error) => {
      // eslint-disable-next-line no-console
      console.error('WebSocket error', error);
    };
    socket.onclose = (event) => {
      if ((event.code === 1006 || event.code === 1011) && Date.now() - openedAt < EDGE_EARLY_DROP_MS) {
        const drops = (edgeEarlyDrops.get(key) || 0) + 1;
        if (drops >= EDGE_EARLY_DROPS) markEdgeDown(key);
        else edgeEarlyDrops.set(key, drops);
      }
      this.resolveRead?.(false);
      this.closed = true;
      this.disconnectedCallback?.();
    };
    self.addEventListener('offline', () => {
      this.close();
      this.resolveRead?.(false);
    });
    this.receive();
    return Promise.resolve(this);
  }

  connectDirect(port: number, ip: string, isTestServer = false, isPremium = false) {
    this.stream = new Uint8Array(0);
    this.canRead = new Promise((resolve) => {
      this.resolveRead = resolve;
    });
    this.closed = false;
    this.website = this.getWebSocketLink(ip, port, isTestServer, isPremium);
    this.client = new WebSocket(this.website, 'binary');
    this.client.binaryType = 'arraybuffer';

    return new Promise((resolve, reject) => {
      if (!this.client) return;
      let hasResolved = false;
      let timeout: ReturnType<typeof globalThis.setTimeout> | undefined;

      this.client.onopen = () => {
        this.receive();
        resolve(this);
        hasResolved = true;
        if (timeout) clearTimeout(timeout);
      };

      this.client.onerror = (error) => {
        // eslint-disable-next-line no-console
        console.error('WebSocket error', error);
        reject(error);
        hasResolved = true;
        if (timeout) clearTimeout(timeout);
      };

      this.client.onclose = (event) => {
        const { code, reason, wasClean } = event;
        if (code !== 1000) {
          // eslint-disable-next-line no-console
          console.error(`Socket ${ip} closed. Code: ${code}, reason: ${reason}, was clean: ${wasClean}`);
        }

        this.resolveRead?.(false);
        this.closed = true;
        if (this.disconnectedCallback) {
          this.disconnectedCallback();
        }
        hasResolved = true;
        if (timeout) clearTimeout(timeout);
      };

      timeout = setTimeout(() => {
        if (hasResolved) return;

        reject(new Error('WebSocket connection timeout'));
        this.resolveRead?.(false);
        this.closed = true;
        if (this.disconnectedCallback) {
          this.disconnectedCallback();
        }
        this.client?.close();
        this.timeout *= 2;
        this.timeout = Math.min(this.timeout, MAX_TIMEOUT);
        timeout = undefined;
      }, this.timeout);

      // CONTEST
      // Seems to not be working, at least in a web worker

      self.addEventListener('offline', () => {
        this.close();
        this.resolveRead?.(false);
      });
    });
  }

  write(data: Uint8Array) {
    if (this.closed) {
      throw closeError;
    }
    this.client?.send(new Uint8Array(data));
  }

  close() {
    this.client?.close();
    this.closed = true;
  }

  receive() {
    if (!this.client) return;
    this.client.onmessage = async (message) => {
      await this.mutex.runExclusive(async () => {
        const data = message.data instanceof ArrayBuffer
          ? new Uint8Array(message.data)
          : new Uint8Array(await new Response(message.data).arrayBuffer());
        this.stream = concat(this.stream, data);
        this.resolveRead?.(true);
      });
    };
  }
}
