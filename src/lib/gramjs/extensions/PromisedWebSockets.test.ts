import {
  afterEach, describe, expect, it, vi,
} from 'vitest';

async function load(flag?: string) {
  vi.resetModules();
  if (flag) vi.stubEnv('TG_TELENOK_WS_EDGE', flag);
  return import('./PromisedWebSockets');
}

describe('Телёнок relay address', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('maps a web DC to the relay, media and premium included', async () => {
    const { getEdgeLink } = await load('1');
    expect(getEdgeLink('zws2.web.telegram.org', false, false)?.url).toBe('wss://edge.telenok.me/apiws/2');
    expect(getEdgeLink('zws2-1.web.telegram.org', false, true)?.url).toBe('wss://edge.telenok.me/apiws_premium/2-1');
    expect(getEdgeLink('zws2.web.telegram.org', true, false)).toBeUndefined();
    expect(getEdgeLink('149.154.167.51', false, false)).toBeUndefined();
  });

  it('is off without the build flag', async () => {
    const { getEdgeLink } = await load();
    expect(getEdgeLink('zws2.web.telegram.org', false, false)).toBeUndefined();
  });

  it('a failed relay rests for five minutes', async () => {
    const { isEdgeDown, markEdgeDown } = await load('1');
    markEdgeDown('2', 1000);
    expect(isEdgeDown('2', 1000 + 4 * 60 * 1000)).toBe(true);
    expect(isEdgeDown('2', 1000 + 5 * 60 * 1000 + 1)).toBe(false);
    expect(isEdgeDown('3', 1000)).toBe(false);
  });
});
