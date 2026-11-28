/* eslint-disable no-null/no-null -- the mock mirrors a JSON API where null is a meaningful value */
// Made-up feed for local runs and screenshots: no real channels or people (as the feed server's
// fixtures/sample.jsonl). Shapes follow telenok/server/openapi.yaml. Pictures are generated SVG.

const now = Date.now();
const ago = (min) => new Date(now - min * 60_000).toISOString().replace(/\.\d{3}Z$/, 'Z');

const PICTURES = {
  coffee: ['#7b4a2e', '#e3b37a', 'cup'],
  croissant: ['#e0a55a', '#fbe3b4', 'sun'],
  river: ['#2a6f97', '#89c2d9', 'waves'],
  bridge: ['#33415c', '#979dac', 'arches'],
  forest: ['#2d6a4f', '#95d5b2', 'trees'],
  city: ['#3c096c', '#ff9e00', 'towers'],
  run: ['#d00000', '#ffba08', 'path'],
  film: ['#212529', '#adb5bd', 'frame'],
  soup: ['#9d0208', '#f48c06', 'cup'],
  code: ['#0b132b', '#5bc0be', 'grid'],
};

function svgPicture(name, w = 1200, h = 800) {
  const [a, b, shape] = PICTURES[name] || ['#555', '#aaa', 'sun'];
  const gridLines = Array.from({ length: 8 }, (_, i) => (
    `<line x1="0" y1="${h * i / 8}" x2="${w}" y2="${h * i / 8}" stroke="#fff" opacity=".15"/>`
    + `<line x1="${w * i / 8}" y1="0" x2="${w * i / 8}" y2="${h}" stroke="#fff" opacity=".15"/>`
  )).join('');
  const shapes = {
    cup: `<rect x="${w * 0.35}" y="${h * 0.38}" width="${w * 0.3}" height="${h * 0.34}" rx="${h * 0.06}"`
      + ' fill="#fff" opacity=".85"/>'
      + `<circle cx="${w * 0.69}" cy="${h * 0.52}" r="${h * 0.07}" fill="none" stroke="#fff"`
      + ` stroke-width="${h * 0.03}" opacity=".85"/>`,
    sun: `<circle cx="${w * 0.5}" cy="${h * 0.5}" r="${h * 0.22}" fill="#fff" opacity=".8"/>`,
    waves: [0, 1, 2].map((i) => {
      const y = h * (0.55 + i * 0.12);
      const yc = h * (0.45 + i * 0.12);
      return `<path d="M0 ${y} Q ${w * 0.25} ${yc} ${w * 0.5} ${y} T ${w} ${y}" stroke="#fff"`
        + ` stroke-width="${h * 0.025}" fill="none" opacity=".7"/>`;
    }).join(''),
    arches: [0, 1, 2, 3].map((i) => (
      `<path d="M${w * (0.1 + i * 0.2)} ${h * 0.8} A ${w * 0.1} ${h * 0.22} 0 0 1 ${w * (0.3 + i * 0.2)} ${h * 0.8}"`
      + ` stroke="#fff" stroke-width="${h * 0.03}" fill="none" opacity=".75"/>`
    )).join(''),
    trees: [0, 1, 2, 3, 4].map((i) => (
      `<polygon points="${w * (0.12 + i * 0.19)},${h * 0.25} ${w * (0.02 + i * 0.19)},${h * 0.8}`
      + ` ${w * (0.22 + i * 0.19)},${h * 0.8}" fill="#fff" opacity=".6"/>`
    )).join(''),
    towers: [0, 1, 2, 3, 4, 5].map((i) => (
      `<rect x="${w * (0.05 + i * 0.155)}" y="${h * (0.3 + (i % 3) * 0.12)}" width="${w * 0.12}" height="${h}"`
      + ' fill="#fff" opacity=".35"/>'
    )).join(''),
    path: `<path d="M${w * 0.1} ${h * 0.9} C ${w * 0.4} ${h * 0.5}, ${w * 0.6} ${h * 0.8}, ${w * 0.9} ${h * 0.2}"`
      + ` stroke="#fff" stroke-width="${h * 0.05}" fill="none" opacity=".8" stroke-linecap="round"/>`,
    frame: `<rect x="${w * 0.2}" y="${h * 0.25}" width="${w * 0.6}" height="${h * 0.5}" rx="${h * 0.03}"`
      + ` fill="none" stroke="#fff" stroke-width="${h * 0.03}" opacity=".7"/>`
      + `<polygon points="${w * 0.45},${h * 0.4} ${w * 0.45},${h * 0.6} ${w * 0.58},${h * 0.5}"`
      + ' fill="#fff" opacity=".8"/>',
    grid: gridLines
      + `<text x="${w * 0.5}" y="${h * 0.56}" font-size="${h * 0.16}" text-anchor="middle" fill="#fff"`
      + ' font-family="monospace">{ }</text>',
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">'
    + `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#g)"/>${shapes[shape]}</svg>`;
}

const hex = (c) => parseInt(c.slice(1), 16);
const img = (name, w = 1200, h = 800) => ({
  url: `/mock/img/${name}-${w}x${h}.svg`,
  width: w,
  height: h,
  placeholder: [hex(PICTURES[name][0]), hex(PICTURES[name][1])],
});

const ch = (id, name, handle, hue, extra = {}) => ({
  id: String(id), account: 'channel', tg_id: 1_000_000_000 + id, name, handle, kind: 'blogger', city: '', bio: '',
  subscribers: 1000, verified: false, initials: '', hue, avatar_url: null, ...extra,
});

const ZERNO = ch(1, 'Кофейня «Зерно»', 'zerno_coffee', 0.05, { kind: 'business', verified: true });
// Telegram's peer colour preset 2 (violet): the name and the avatar in it, as Telegram draws them
const KAZAN = ch(2, 'Город у реки', 'gorod_u_reki', 2.5 / 7, { peer_color: { id: 2 } });
const RUN = ch(3, 'Бег по утрам', 'run_mornings', 0.45);
const KINO = ch(4, 'Кино без спойлеров', 'kino_bez', 0.3);
const IT = ch(5, 'Код на пальцах', 'kod_na_paltsah', 0.62);
const SOUP = ch(6, 'Суп дня', 'sup_dnya', 0.18);
const ANNA = {
  ...ch(7, 'Анна Лебедева', 'anna_lebedeva', 0.9), account: 'user', tg_id: undefined,
};

const people = [
  ['Мария К.', 0.9], ['Олег', 0.33], ['Илья Петров', 0.62], ['Света', 0.05], ['Дмитрий', 0.45], ['Ксения', 0.75],
].map(([name, hue], i) => ({
  id: 500 + i, kind: 'user', name, username: null, initials: '', hue, avatar_url: null,
}));

const len = (s) => s.length; // our texts are BMP-only, UTF-16 = length

function ent(text, kind, part, extra = {}) {
  const offset = text.indexOf(part);
  return { kind, offset, length: len(part), ...extra };
}

const t1 = 'Новая обжарка: Эфиопия Иргачефф 🍓\nЯгодная, с цветочным послевкусием. '
  + 'Пробуйте в фильтре и в эспрессо — до воскресенья второй кофе за полцены.\n\nБаумана, 12 · с 8 утра\n\n#кофе';
const t2 = 'Набережную открыли после ремонта. Новые скамейки, подсветка и велодорожка до самого моста — '
  + 'прошли весь маршрут и сняли, как она выглядит вечером. #город';
const t3 = 'Пять правил для тех, кто начинает бегать зимой #бег\n\n'
  + '1. Одевайтесь так, будто на улице на 10 градусов теплее.\n'
  + '2. Первые 10 минут — только разминка.\n'
  + '3. Кроссовки с протектором, а не беговые «тапки».\n'
  + '4. Дышите носом, пока можете.\n'
  + '5. После пробежки — сразу в тепло.\n\n'
  + 'А главное: лучше 20 минут три раза в неделю, чем час раз в месяц. '
  + 'Мы собрались в субботу в 9:00 у входа в парк — присоединяйтесь, темп разговорный, никто не отстаёт.';
const longTail = ' Подробнее о том, как выбрать кроссовки для зимы: смотрите на подошву — '
  + 'глубокий протектор держит на снегу, мягкая резина не дубеет на морозе. '
  + 'Мембрана нужна, если бегаете по слякоти, а в сухой мороз лучше сетка и тёплый носок. '
  + 'Не берите размер впритык: в тёплом носке нога больше. '
  + 'И не забывайте про светоотражатели — зимой темнеет рано, '
  + 'а водители видят бегуна в тёмной одежде слишком поздно. '
  + 'Мы проверили пять моделей на одной и той же трассе в парке и расскажем о каждой в следующих постах.';
const t4 = 'Без спойлеров: «Северный ветер» — тихая драма о маяке и двух братьях. '
  + 'Финал обсуждаем только под спойлером: брат возвращается. Смотреть в кино до конца месяца.';
const t5 = 'Почему ваш сайт тормозит на телефоне? '
  + 'Чаще всего — из-за картинок без размеров и шрифтов, которые грузятся последними. '
  + 'Разобрали на примере в статье.';
const t6 = 'Какой суп варим в пятницу?';
const t7 = 'Сегодня впервые испекла хлеб на закваске! Корочка хрустит, мякиш пористый — сама не верю. '
  + 'Рецепт выложу, если интересно 🙂';

const stats = (views, likes, comments, shares = 0) => ({ views, likes, comments, shares });

export const POSTS = [
  {
    id: '101', author: ZERNO, channel_message_id: 812, published_at: ago(25), text: t1,
    entities: [],
    all_entities: [ent(t1, 'bold', 'Новая обжарка: Эфиопия Иргачефф'), ent(t1, 'italic', 'второй кофе за полцены')],
    media: { photo: { _0: img('coffee') } }, stats: stats(4210, 186, 23, 12),
    reason: { kind: 'nearby', text: '' }, topics: [], score: 1,
    discussion: { group_id: 2000000001, top_message_id: 5100 }, liked: false,
    reaction_counts: { '❤': 120 }, top_commenters: [people[0], people[1], people[3]],
  },
  {
    id: '102', author: KAZAN, channel_message_id: 3301, published_at: ago(70), text: t2,
    entities: [], all_entities: [],
    media: { album: { _0: [img('river'), img('bridge', 1000, 1000), img('city', 1000, 1000)] } },
    stats: stats(18900, 954, 64, 210), reason: { kind: 'trending', text: '' }, topics: [], score: 1,
    discussion: { group_id: 2000000002, top_message_id: 7000 }, liked: true,
    reaction_counts: { '❤': 610 }, top_commenters: [people[2], people[4]],
    // Forwarded, with the post's inline buttons (a callback and a link), as iOS 100031's giveaway post
    forward: {
      kind: 'channel', id: 1_000_000_099, name: 'Городские новости', username: 'gorod_news', message_id: 77,
      url: 'https://t.me/gorod_news/77',
    },
    buttons: [
      [{ text: 'Иду! (1 219)', kind: 'callback', data: 'am9pbg==' }],
      [{ text: 'Маршрут', kind: 'url', url: 'https://example.com/route' }],
    ],
  },
  {
    id: '103', author: RUN, channel_message_id: 98, published_at: ago(190), text: t3 + longTail,
    entities: [],
    all_entities: [
      ent(t3, 'bold', 'Пять правил для тех, кто начинает бегать зимой'),
      ent(t3, 'blockquote', 'А главное: лучше 20 минут три раза в неделю, чем час раз в месяц.'),
    ],
    media: null, stats: stats(2300, 77, 9), reason: { kind: 'topic', text: '' }, topics: [], score: 1,
    discussion: { group_id: 2000000003, top_message_id: 900 }, liked: false,
    reaction_counts: { '❤': 50 }, top_commenters: [],
  },
  {
    id: '104', author: KINO, channel_message_id: 450, published_at: ago(60 * 26), text: t4,
    entities: [], all_entities: [ent(t4, 'spoiler', 'брат возвращается'), ent(t4, 'italic', '«Северный ветер»')],
    media: { video: { _0: { url: '/mock/none.mp4', poster: img('film', 1280, 720), duration: 94 } } },
    stats: stats(7600, 310, 0), reason: { kind: 'similar', text: '' }, topics: [], score: 1,
    discussion: null, liked: false,
    reaction_counts: {}, top_commenters: [],
  },
  {
    id: '105', author: IT, channel_message_id: 77, published_at: ago(60 * 30), text: t5,
    entities: [], all_entities: [ent(t5, 'code', 'картинок без размеров')],
    media: {
      link: {
        _0: {
          url: 'https://example.com/mobile-speed',
          site: 'Код на пальцах',
          title: 'Сайт тормозит на телефоне: 7 причин',
          description: 'Размеры картинок, шрифты, третьи скрипты и что с ними делать.',
          image: img('code', 1200, 630),
        },
      },
    },
    stats: stats(1500, 64, 4), reason: { kind: 'topic', text: '' }, topics: [], score: 1,
    discussion: { group_id: 2000000005, top_message_id: 300 }, liked: false,
    reaction_counts: {}, top_commenters: [people[5]],
  },
  {
    id: '106', author: SOUP, channel_message_id: 15, published_at: ago(60 * 50), text: t6,
    entities: [], all_entities: [],
    media: {
      poll: {
        _0: {
          question: 'Какой суп варим в пятницу?',
          options: ['Борщ', 'Солянка', 'Тыквенный крем-суп'],
          votes: [61, 23, 40],
          voters: 124,
          multiple: false,
        },
      },
    },
    stats: stats(980, 21, 0), reason: { kind: 'new', text: '' }, topics: [], score: 1,
    discussion: null, liked: false, reaction_counts: {}, top_commenters: [],
  },
  {
    id: '107', author: ANNA, channel_message_id: 0, published_at: ago(60 * 5), text: t7,
    entities: [], all_entities: [], media: { photo: { _0: img('croissant', 1000, 1100) } },
    stats: stats(0, 14, 0), reason: { kind: 'new', text: '' }, topics: [], score: 1,
    discussion: null, liked: false, reaction_counts: {}, top_commenters: [],
  },
  {
    id: '108', author: KAZAN, channel_message_id: 3299, published_at: ago(60 * 60),
    text: 'В субботу в парке — ярмарка выходного дня: '
      + 'фермерские продукты, мастер-классы для детей и живая музыка с 12:00.',
    entities: [], all_entities: [], media: { photo: { _0: img('forest', 1200, 700) } },
    stats: stats(9100, 402, 12), reason: { kind: 'nearby', text: '' }, topics: [], score: 1,
    discussion: { group_id: 2000000002, top_message_id: 6990 }, liked: false,
    reaction_counts: { '❤': 300 }, top_commenters: [people[1], people[4], people[5]],
  },
];

const c = (id, author, text, min, extra = {}) => ({
  message_id: id, reply_to: 5100, date: ago(min), score: 0, folded: false, fold_reasons: [], replies: 0, reactions: 0,
  from_channel: false, text, entities: [], author, reaction_counts: {}, ...extra,
});

export const COMMENTS = {
  101: [
    c(5101, people[0], 'Вчера брала в фильтре — очень яркая, как ягодный морс 😍', 20, {
      score: 9, reactions: 14, reaction_counts: { '❤': 14 },
    }),
    c(5102, null, 'Спасибо! Привозите друзей — акция до воскресенья ☕️', 18, {
      reply_to: 5101, from_channel: true, score: 4,
    }),
    c(5103, people[1], 'А в зёрнах можно купить? Хочу домой в турку.', 16, { score: 6, reactions: 3 }),
    c(5104, null, 'Можно, пачки по 250 г у кассы. Для турки смелем мельче.', 14, {
      reply_to: 5103, from_channel: true, score: 3,
    }),
    c(5105, people[3], 'Беру каждое утро по пути на работу, лучший капучино на районе', 12, { score: 5 }),
    c(5106, people[4], 'Олег, бери на пробу маленькую — она очень кислотная, на любителя', 10, {
      reply_to: 5103, score: 2,
    }),
    c(5107, people[1], 'Дмитрий, спасибо, учту!', 8, { reply_to: 5106, score: 1 }),
    c(5108, people[5], 'А есть без лактозы?', 6, { reply_to: 5101, score: 1 }),
    c(5109, people[2], 'Подписывайтесь на мой канал про крипту, ссылка в профиле!!!', 5, {
      folded: true, fold_reasons: ['link_spam'], score: -5,
    }),
  ],
};

export function commentsFor(postId, signedIn) {
  const list = COMMENTS[postId] || [];
  return {
    post_id: String(postId), discussion: null, count: list.length, spam_policy: 'fold',
    comments: list.map((x) => ({ ...x, author: signedIn ? x.author : null })),
  };
}

export function picture(path) {
  const m = /^\/mock\/img\/([a-z]+)-(\d+)x(\d+)\.svg$/.exec(path);
  return m ? svgPicture(m[1], Number(m[2]), Number(m[3])) : undefined;
}
