import type { FeedPost } from './types';

import {
  cardAuthor, collectibleAccent, colorIndex, formatTime, forwardLine, isEdited, peerColorKey, peerHue, telegramHue,
} from './helpers';

describe('feed peer colours', () => {
  it('draws the avatar in the preset’s base colour, as Telegram’s AvatarNode (id % 7)', () => {
    expect(colorIndex(peerHue({ id: 2 }, 1))).toBe(2);
    expect(colorIndex(peerHue({ id: 9 }, 1))).toBe(2);
    // No colour of its own: Telegram's id % 7, also for a channel id with -100
    expect(colorIndex(peerHue(undefined, 15))).toBe(1);
    expect(colorIndex(telegramHue('-1009500008'))).toBe(9500008 % 7);
  });

  it('names take the preset itself (7+ from the server config), else the avatar colour', () => {
    expect(peerColorKey({ hue: 0.1, peer_color: { id: 9 } })).toBe(9);
    expect(peerColorKey({ hue: 2.5 / 7 })).toBe(2);
  });

  it('a person’s post is on Telegram’s colour of their id, as iOS’s TelenokFeedPersonAdapter', () => {
    // 5441187193 % 7 = 1: orange, whatever their own colour
    const person = cardAuthor({ account: 'user', tg_id: 5441187193, hue: 30, peer_color: { id: 0 } });
    expect(peerColorKey(person)).toBe(1);
    expect(colorIndex(person.hue)).toBe(1);
    // The editorial author has no Telegram id: its hue, green, as iOS (tgId nil → hue × 7)
    expect(peerColorKey(cardAuthor({ account: 'editorial', hue: 0.5 }))).toBe(3);
    const channel = { account: 'channel', tg_id: 5441187193, hue: 0.1, peer_color: { id: 9 } };
    expect(cardAuthor(channel)).toBe(channel);
  });

  it('«изменено» from the server’s edit date, or from Telegram itself when signed in', () => {
    const post = { edited_at: '2026-11-28T17:24:00Z' } as FeedPost;
    expect(isEdited(post)).toBe(true);
    expect(isEdited({ ...post, edited_at: undefined })).toBe(false);
    expect(isEdited(post, { isEdited: false })).toBe(false);
  });

  it('a collectible colour gives its accent, the dark one at night', () => {
    const c = { accent: 0xff0000, dark_accent: 0x00ff00, colors: [0xff0000] };
    expect(collectibleAccent(c, false)).toBe('#ff0000');
    expect(collectibleAccent(c, true)).toBe('#00ff00');
    expect(collectibleAccent({ id: 2 }, true)).toBeUndefined();
  });

  it('writes the forward line as Telegram', () => {
    const post = { forward: { kind: 'channel', name: 'Jet Feed' } } as FeedPost;
    expect(forwardLine(post)).toBe('Переслано из Jet Feed');
    expect(forwardLine({} as FeedPost)).toBeUndefined();
  });

  it('writes a post’s time as Telegram’s meta: the time only, whatever the day', () => {
    const d = new Date(2026, 10, 26, 23, 2);
    expect(formatTime(d.toISOString())).toBe('23:02');
    expect(formatTime('bad')).toBe('');
  });
});
