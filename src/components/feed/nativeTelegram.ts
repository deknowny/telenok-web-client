// The signed-in web client's NativeSource: a public channel's post read with the reader's own session
// (contacts.resolveUsername, channels.getMessages), reactions set with messages.sendReaction. Only the
// full client imports this file; the Mini App's build has no MTProto.

import { getGlobal } from '../../global';

import type {
  ApiChat, ApiKeyboardButton, ApiMessage, ApiPhoto, ApiTypePeerColor,
} from '../../api/types';
import type { CallbackAnswer, NativeInfo, NativeSource } from './native';
import type {
  FeedEntity, FeedEntityKind, FeedForward, FeedImage, FeedMedia, FeedPage, FeedPost, PeerColor, PostButton,
} from './types';
import { ApiMediaFormat, ApiMessageEntityTypes, MAIN_THREAD_ID } from '../../api/types';

import { ALL_FOLDER_ID, ARCHIVED_FOLDER_ID } from '../../config';
import { getChatAvatarHash } from '../../global/helpers/chats';
import { getPhotoMediaHash, getVideoMediaHash } from '../../global/helpers/messageMedia';
import { selectChatLastMessage } from '../../global/selectors/chats';
import { getOrderedIds } from '../../util/folderManager';
import * as mediaLoader from '../../util/mediaLoader';
import { callApi } from '../../api/gramjs';
import { initials, isPersonPost, peerHue } from './helpers';

const chats = new Map<string, Promise<ApiChat | undefined>>();

function chatOf(post: FeedPost) {
  // A post from the reader's own channels («Подписки») knows its chat, a private one too
  if (post.tg_chat_id) return Promise.resolve(getGlobal().chats.byId[post.tg_chat_id]);
  const handle = post.author.handle;
  if (!handle || isPersonPost(post)) return Promise.resolve(undefined);
  const key = handle.toLowerCase();
  if (!chats.has(key)) {
    // Only a channel: for a user or a bot messages.getMessages would read the reader's own message box
    chats.set(key, callApi('getChatByUsername', handle)
      .then((r) => (r?.chat?.type === 'chatTypeChannel' ? r.chat : undefined))
      .catch(() => undefined));
  }
  return chats.get(key)!;
}

function hexToInt(hex?: string) {
  return hex ? parseInt(hex.replace('#', ''), 16) : undefined;
}

/** Web A's peer colour as the feed server's (`PeerColor`): the preset, or a collectible's colours. */
export function peerColorOf(color: ApiTypePeerColor | undefined): PeerColor | null {
  if (!color) return null; // eslint-disable-line no-null/no-null -- «no colour of its own»
  if (color.type === 'regular') {
    return color.color !== undefined ? { id: color.color } : null; // eslint-disable-line no-null/no-null
  }
  return {
    accent: hexToInt(color.accentColor),
    colors: color.colors.map((c) => hexToInt(c)!),
    dark_accent: hexToInt(color.darkAccentColor),
    dark_colors: color.darkColors?.map((c) => hexToInt(c)!),
  };
}

/** «Переслано из …» as Web A has it: the source channel or person by the ids in the forward header. */
function forwardOf(message: ApiMessage): FeedForward | null {
  const f = message.forwardInfo;
  if (!f) return null; // eslint-disable-line no-null/no-null -- not forwarded
  const global = getGlobal();
  const peerId = f.fromChatId || f.fromId;
  const chat = peerId ? global.chats.byId[peerId] : undefined;
  const user = peerId ? global.users.byId[peerId] : undefined;
  if (chat) {
    const username = chat.usernames?.find((u) => u.isActive)?.username;
    return {
      kind: 'channel',
      name: chat.title || '',
      username,
      message_id: f.channelPostId ?? f.fromMessageId,
      url: username ? `https://t.me/${username}${f.channelPostId ? `/${f.channelPostId}` : ''}` : undefined,
    };
  }
  if (user) {
    const username = user.usernames?.find((u) => u.isActive)?.username;
    return {
      kind: 'user',
      name: [user.firstName, user.lastName].filter(Boolean).join(' '),
      username,
      url: username ? `https://t.me/${username}` : undefined,
    };
  }
  if (f.hiddenUserName) return { kind: 'hidden', name: f.hiddenUserName };
  return null; // eslint-disable-line no-null/no-null -- a source this session does not know
}

/** Web A's inline button as the feed server's (`PostButton`). */
function buttonOf(button: ApiKeyboardButton): PostButton {
  const { action } = button;
  const out: PostButton = { text: button.text, kind: 'other' };
  switch (action.type) {
    case 'url': return { ...out, kind: 'url', url: action.url };
    case 'urlAuth': return { ...out, kind: 'login_url', url: action.url };
    case 'webView': return { ...out, kind: 'web_app', url: action.url };
    case 'callback':
      return { ...out, kind: 'callback', data: btoa(action.data), requires_password: action.requiresPassword };
    case 'switchBotInline': return { ...out, kind: 'switch_inline', value: action.query };
    case 'copy': return { ...out, kind: 'copy', value: action.copyText };
    case 'game': return { ...out, kind: 'game' };
    case 'buy': return { ...out, kind: 'buy' };
    case 'disabled': return { ...out, kind: 'disabled' };
    default: return out;
  }
}

function infoOf(message: ApiMessage, chat?: ApiChat): NativeInfo {
  const reactions = (message.reactions?.results || [])
    .filter((r) => r.reaction.type === 'emoji')
    .map((r) => ({
      emoji: (r.reaction as { emoticon: string }).emoticon,
      count: r.count,
      chosen: r.chosenOrder !== undefined,
    }))
    .sort((a, b) => b.count - a.count);
  return {
    reactions,
    views: message.viewsCount,
    isEdited: message.isEdited,
    peerColor: chat ? peerColorOf(chat.color) : undefined,
    forward: forwardOf(message),
    buttons: (message.inlineButtons || []).map((row) => row.map(buttonOf)),
  };
}

async function fetchInfo(post: FeedPost) {
  const chat = await chatOf(post);
  if (!chat) return undefined;
  // fetchMessagesById throws instead of reporting an error to the person, as fetchMessage would
  const messages = await callApi('fetchMessagesById', { chat, messageIds: [post.channel_message_id] })
    .catch(() => undefined);
  const message = messages?.find((m) => m.id === post.channel_message_id);
  return message ? { ...infoOf(message, chat), canJoin: Boolean(chat.isNotJoined) } : undefined;
}

const nativeTelegram: NativeSource = {
  load: fetchInfo,
  async join(post) {
    const chat = await chatOf(post);
    if (!chat?.accessHash) return;
    await callApi('joinChannel', { channelId: chat.id, accessHash: chat.accessHash }).catch(() => undefined);
  },
  async react(post, emoji, isChosen) {
    const chat = await chatOf(post);
    if (!chat) return undefined;
    const current = await fetchInfo(post);
    const mine = (current?.reactions || []).filter((r) => r.chosen).map((r) => r.emoji);
    const next = isChosen ? mine.filter((e) => e !== emoji) : [...mine.filter((e) => e !== emoji), emoji];
    await callApi('sendReaction', {
      chat,
      messageId: post.channel_message_id,
      reactions: next.map((emoticon) => ({ type: 'emoji' as const, emoticon })),
    }).catch(() => undefined);
    return fetchInfo(post);
  },
  async callback(post, button): Promise<CallbackAnswer | undefined> {
    const chat = await chatOf(post);
    if (!chat || button.kind !== 'callback') return undefined;
    const answer = await callApi('answerCallbackButton', {
      chatId: chat.id,
      accessHash: chat.accessHash,
      messageId: post.channel_message_id,
      data: button.data ? atob(button.data) : undefined,
    }).catch(() => undefined);
    if (!answer) return undefined;
    return { message: answer.message, isAlert: Boolean(answer.alert), url: answer.url };
  },
};

export default nativeTelegram;

// MARK: «Подписки» from the reader's own channels, as iOS (LocalChannelsFeedContext): the 40 most recently
// active subscribed broadcast channels of the main and archived chat lists, 10 latest posts each, merged
// by date, newest first; an album is one post.

const CHANNEL_LIMIT = 40;
const POSTS_PER_CHANNEL = 10;

const ENTITY_KINDS: Partial<Record<ApiMessageEntityTypes, FeedEntityKind>> = {
  [ApiMessageEntityTypes.Bold]: 'bold',
  [ApiMessageEntityTypes.Italic]: 'italic',
  [ApiMessageEntityTypes.Underline]: 'underline',
  [ApiMessageEntityTypes.Strike]: 'strike',
  [ApiMessageEntityTypes.Spoiler]: 'spoiler',
  [ApiMessageEntityTypes.Code]: 'code',
  [ApiMessageEntityTypes.Pre]: 'pre',
  [ApiMessageEntityTypes.Url]: 'url',
  [ApiMessageEntityTypes.TextUrl]: 'text_url',
  [ApiMessageEntityTypes.Mention]: 'mention',
  [ApiMessageEntityTypes.Hashtag]: 'hashtag',
  [ApiMessageEntityTypes.Cashtag]: 'cashtag',
  [ApiMessageEntityTypes.Email]: 'email',
  [ApiMessageEntityTypes.Phone]: 'phone',
  [ApiMessageEntityTypes.Blockquote]: 'blockquote',
};

function entitiesOf(message: ApiMessage): FeedEntity[] {
  return (message.content.text?.entities || []).flatMap((e) => {
    const kind = ENTITY_KINDS[e.type as ApiMessageEntityTypes];
    if (!kind) return [];
    return [{ kind, offset: e.offset, length: e.length, url: 'url' in e ? (e.url) : undefined }];
  });
}

async function blobUrl(hash?: string) {
  if (!hash) return undefined;
  try {
    return (await mediaLoader.fetch(hash, ApiMediaFormat.BlobUrl)) as string | undefined;
  } catch {
    return undefined;
  }
}

async function imageOf(photo: ApiPhoto): Promise<FeedImage | undefined> {
  const size = photo.sizes.reduce<ApiPhoto['sizes'][number] | undefined>(
    (best, s) => (!best || s.width * s.height > best.width * best.height ? s : best), undefined,
  );
  const url = await blobUrl(getPhotoMediaHash(photo, 'inline'));
  if (!url) return undefined;
  return { url, width: size?.width || 1, height: size?.height || 1, placeholder: [] };
}

async function mediaOf(messages: ApiMessage[]): Promise<FeedMedia | undefined> {
  const photos = messages.map((m) => m.content.photo).filter((photo): photo is ApiPhoto => Boolean(photo));
  if (photos.length > 1) {
    const images = (await Promise.all(photos.map(imageOf))).filter((image): image is FeedImage => Boolean(image));
    return images.length ? { album: { _0: images } } : undefined;
  }
  if (photos.length === 1) {
    const image = await imageOf(photos[0]);
    return image ? { photo: { _0: image } } : undefined;
  }
  const video = messages.map((m) => m.content.video).find(Boolean);
  if (video) {
    const url = getVideoMediaHash(video, 'inline');
    const poster = video.thumbnail?.dataUri;
    if (!url || !poster) return undefined;
    return {
      video: {
        _0: {
          url: String(await mediaLoader.fetch(url, ApiMediaFormat.Progressive)),
          poster: { url: poster, width: video.width || 16, height: video.height || 9, placeholder: [] },
          duration: video.duration,
        },
      },
    };
  }
  return undefined;
}

const avatars = new Map<string, Promise<string | undefined>>();

/** One card from a channel's message, or its album's messages (the caption is the album's text). */
async function postOf(chat: ApiChat, group: ApiMessage[]): Promise<FeedPost> {
  const first = group[0];
  const withText = group.find((m) => m.content.text?.text) || first;
  if (!avatars.has(chat.id)) avatars.set(chat.id, blobUrl(getChatAvatarHash(chat)));
  const info = infoOf(first, chat);
  const heart = info.reactions.find((r) => r.emoji === '❤' || r.emoji === '❤️');
  return {
    id: `tg:${chat.id}:${first.id}`,
    author: {
      id: `tg:${chat.id}`,
      account: 'channel',
      name: chat.title || '',
      handle: chat.usernames?.find((u) => u.isActive)?.username || '',
      verified: Boolean(chat.isVerified),
      initials: initials(chat.title || ''),
      hue: peerHue(info.peerColor, chat.id),
      peer_color: info.peerColor,
      avatar_url: await avatars.get(chat.id),
    },
    channel_message_id: first.id,
    published_at: new Date(first.date * 1000).toISOString(),
    text: withText.content.text?.text || '',
    entities: entitiesOf(withText),
    media: await mediaOf(group),
    stats: { likes: heart?.count || 0, comments: 0, shares: 0, views: first.viewsCount || 0 },
    liked: Boolean(heart?.chosen),
    reaction_counts: Object.fromEntries(info.reactions.map((r) => [r.emoji, r.count])),
    forward: info.forward,
    buttons: info.buttons,
    tg_chat_id: chat.id,
  };
}

type Pending = { chat: ApiChat; group: ApiMessage[]; date: number };
let pendingList: Promise<Pending[]> | undefined;

async function collect(): Promise<Pending[]> {
  const global = getGlobal();
  const ids = [...(getOrderedIds(ALL_FOLDER_ID) || []), ...(getOrderedIds(ARCHIVED_FOLDER_ID) || [])];
  const channels = [...new Set(ids)]
    .map((id) => global.chats.byId[id])
    .filter((chat): chat is ApiChat => Boolean(chat) && chat.type === 'chatTypeChannel' && !chat.isNotJoined)
    .map((chat) => ({ chat, date: selectChatLastMessage(global, chat.id)?.date || 0 }))
    .sort((a, b) => b.date - a.date)
    .slice(0, CHANNEL_LIMIT)
    .map(({ chat }) => chat);
  const histories = await Promise.all(channels.map(async (chat) => {
    const result = await callApi('fetchMessages', { chat, threadId: MAIN_THREAD_ID, limit: POSTS_PER_CHANNEL })
      .catch(() => undefined);
    const messages = (result?.messages || []).filter((m) => !m.content.action);
    const groups = new Map<string, ApiMessage[]>();
    messages.forEach((m) => {
      const key = m.groupedId ? `g${m.groupedId}` : `m${m.id}`;
      groups.set(key, [...(groups.get(key) || []), m]);
    });
    return [...groups.values()].map((group) => {
      const sorted = group.sort((a, b) => a.id - b.id);
      return { chat, group: sorted, date: sorted[0].date };
    });
  }));
  return histories.flat().sort((a, b) => b.date - a.date);
}

/** A page of «Подписки»: the cursor is the offset in the merged list. */
export async function subscriptionsPage(cursor: string | undefined, limit: number): Promise<FeedPage> {
  if (!cursor) pendingList = collect();
  const list = await (pendingList ||= collect());
  const offset = Number(cursor) || 0;
  const items = await Promise.all(list.slice(offset, offset + limit).map(({ chat, group }) => postOf(chat, group)));
  // eslint-disable-next-line no-null/no-null -- the feed API's «no more pages»
  const next = offset + limit < list.length ? String(offset + limit) : null;
  return {
    items,
    next_cursor: next,
    empty: list.length ? undefined : { kind: 'no_follows', text: '' },
  };
}

nativeTelegram.subscriptions = subscriptionsPage;
