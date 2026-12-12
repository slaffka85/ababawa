#!/usr/bin/env node
/**
 * Наполняет демо-базу реалистичными данными для скриншотов страницы входа.
 *
 * Скрипт работает с запущенным API (`ABV_SEED=false`, отдельная БД вроде
 * `abavava_screens`): создаёт семью Орловых, общий чат и личные диалоги, а затем пишет
 * SQL-файл с сообщениями, отметками прочтения и историей звонков. Абсолютные
 * даты считаются от `now()` в момент применения SQL, поэтому переписка
 * выглядит «сегодня/вчера», а не «всё в одну минуту».
 *
 * Запуск:
 *   node web/tools/screenshots/seed-demo.mjs
 *   docker exec -i abavava-postgres-1 psql -U abavava -d abavava_screens \
 *     -v ON_ERROR_STOP=1 -f /tmp/demo-data.sql
 *
 * Пароль всех демо-аккаунтов — `password123` (только локальная демо-БД).
 */

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const API = process.env.ABV_DEMO_API ?? 'http://127.0.0.1:8082/api/v1';
const WEB_ORIGIN = (process.env.ABV_DEMO_WEB ?? 'http://localhost:5174').replace(/\/$/, '');
const PASSWORD = 'password123';
const GROUP_TITLE = 'Семья';
const OUTPUT = join(dirname(fileURLToPath(import.meta.url)), 'demo-data.sql');

/** Семья Орловых: папа смотрит чат, мама и сын пишут с другой стороны. */
const USERS = [
  { key: 'papa', nickname: 'Папа', email: 'sergey.orlov@mail.ru', avatar: 'papa.jpg' },
  { key: 'mama', nickname: 'Мама', email: 'olga.orlov@mail.ru', avatar: 'mama.jpg' },
  { key: 'misha', nickname: 'Миша', email: 'misha.orlov@mail.ru', avatar: 'misha.jpg' },
];

/** Сообщения по диалогам: `at` — сдвиг от now() в формате SQL-интервала. */
const MESSAGES = {
  mama: [
    { from: 'mama', at: '1 day 6 hours', body: 'Ключи, кажется, остались на крючке у двери.' },
    { from: 'papa', at: '1 day 5 hours 40 minutes', body: 'Нашёл, они в кармане куртки.' },
    { from: 'mama', at: '2 hours 10 minutes', body: 'Не задерживайся. Мы уже соскучились.' },
  ],
  misha: [
    { from: 'misha', at: '1 day 3 hours', body: 'Пап, я контрольную по геометрии написал на пять!' },
    { from: 'papa', at: '1 day 2 hours 40 minutes', body: 'Вот это да. Вечером расскажешь, как решал.' },
    { from: 'misha', at: '35 minutes', body: 'А мороженое можно фисташковое? Я честно заслужил.' },
  ],
  group: [
    { from: 'mama', at: '1 day 4 hours', body: 'Пап, завтра ты во сколько будешь?' },
    { from: 'misha', at: '1 day 3 hours 50 minutes', body: 'Если рано — пойдём на площадку, ладно?' },
    { from: 'papa', at: '1 day 3 hours 40 minutes', body: 'Постараюсь к шести. Что хотите на ужин?' },
    { from: 'mama', at: '1 day 3 hours 30 minutes', body: 'Сделаю котлеты. Хлеб только купи, бородинский.' },
    { from: 'misha', at: '1 day 3 hours 20 minutes', body: 'И мороженое! Я сегодня пятёрку получил.' },
    { from: 'papa', at: '1 day 3 hours 10 minutes', body: 'Тогда и мороженое. Горжусь тобой, Миш.' },
    { from: 'mama', at: '1 day 3 hours', body: 'Мы тебя ждём. Не сиди там допоздна.' },
    { from: 'mama', at: '48 minutes', body: 'Уже выехал?' },
    { from: 'papa', at: '40 minutes', body: 'Да, я в метро. Бородинский и молоко, верно?' },
    { from: 'mama', at: '34 minutes', body: 'Да. И мороженое — Миша напоминал весь вечер.' },
    { from: 'misha', at: '26 minutes', body: 'Я накрыл на стол. Твою тарелку поставил у окна.' },
    { from: 'papa', at: '18 minutes', body: 'Спасибо, сынок. Через десять минут буду.' },
    { from: 'mama', at: '12 minutes', body: 'Осторожнее: лифт опять барахлит, лучше по лестнице.' },
    { from: 'misha', at: '6 minutes', body: 'Мы с мамой у двери. Ждём!' },
  ],
};

/**
 * Кто до какого сообщения дочитал. Ключ — `conv:user`, значение — client_id
 * сообщения. У папы в личном чате с Мишей прочитано только второе сообщение,
 * поэтому последнее («фисташковое мороженое») остаётся непрочитанным.
 */
const READS = {
  'mama:papa': 'mama-3',
  'mama:mama': 'mama-3',
  'misha:papa': 'misha-2',
  'misha:misha': 'misha-3',
  'group:papa': 'group-14',
  'group:mama': 'group-14',
  'group:misha': 'group-14',
};

/** История звонков папы: направление, тип, статус и длительность. */
const CALLS = [
  { conv: 'mama', dir: 'in', kind: 'video', status: 'ended', at: '1 day 5 hours', duration: 860, reason: 'hangup' },
  { conv: 'misha', dir: 'out', kind: 'audio', status: 'missed', at: '5 hours', duration: 0, reason: 'timeout' },
  { conv: 'mama', dir: 'out', kind: 'audio', status: 'ended', at: '3 hours', duration: 247, reason: 'hangup' },
];

async function request(path, { method = 'GET', token, body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
  }
  return { status: response.status, ok: response.ok, json };
}

async function waitForApi() {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const health = await request('/healthz');
      if (health.ok) return;
    } catch {
      // API ещё поднимается.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`API ${API} не ответил за 60 секунд`);
}

/** Логин, а для нового пользователя — регистрация и подтверждение кода. */
async function ensureUser(user) {
  const login = await request('/auth/login', {
    method: 'POST',
    body: { email: user.email, password: PASSWORD },
  });
  if (login.ok) return login.json;

  const register = await request('/auth/register', {
    method: 'POST',
    body: { email: user.email, nickname: user.nickname, password: PASSWORD },
  });
  if (!register.ok && register.status !== 409) {
    throw new Error(`register ${user.email}: ${register.status} ${JSON.stringify(register.json)}`);
  }
  if (register.status === 409) {
    const retry = await request('/auth/login', {
      method: 'POST',
      body: { email: user.email, password: PASSWORD },
    });
    if (!retry.ok) throw new Error(`login ${user.email}: ${retry.status} ${JSON.stringify(retry.json)}`);
    return retry.json;
  }

  const code = register.json?.dev_code;
  if (!code) {
    throw new Error('API не вернул dev_code: запустите его с ABV_ENV=development и ABV_MAIL_ENABLED=false');
  }
  const verify = await request('/auth/verify', {
    method: 'POST',
    body: { email: user.email, code },
  });
  if (!verify.ok) throw new Error(`verify ${user.email}: ${verify.status} ${JSON.stringify(verify.json)}`);
  return verify.json;
}

async function ensureDirect(token, peerId) {
  const response = await request('/conversations', {
    method: 'POST',
    token,
    body: { kind: 'direct', peer_id: peerId },
  });
  if (!response.ok) throw new Error(`createDirect: ${response.status} ${JSON.stringify(response.json)}`);
  return response.json.conversation.id;
}

async function ensureGroup(token, memberIds) {
  const list = await request('/conversations?limit=50', { token });
  const existing = list.json?.items?.find(
    (view) => view.conversation.kind === 'group' && view.conversation.title === GROUP_TITLE,
  );
  if (existing) return existing.conversation.id;

  const response = await request('/conversations', {
    method: 'POST',
    token,
    body: { kind: 'group', title: GROUP_TITLE, member_ids: memberIds },
  });
  if (!response.ok) throw new Error(`createGroup: ${response.status} ${JSON.stringify(response.json)}`);
  return response.json.conversation.id;
}

const sqlQuote = (value) => `'${String(value).replace(/'/g, "''")}'`;

function messageRows(conversations, users) {
  const rows = [];
  let index = 0;
  for (const [key, messages] of Object.entries(MESSAGES)) {
    messages.forEach((message, position) => {
      index += 1;
      const clientId = `${key}-${position + 1}`;
      rows.push(
        `  (${sqlQuote(conversations[key])}, ${sqlQuote(users[message.from])}, 'text', ` +
          `${sqlQuote(message.body)}, ${sqlQuote(clientId)}, now() - interval '${message.at}')`,
      );
    });
  }
  return { rows, count: index };
}

function buildSql(conversations, users) {
  const ids = Object.fromEntries(Object.entries(users).map(([key, user]) => [key, user.id]));
  const conversationIds = Object.values(conversations);
  const userIds = Object.values(ids);
  const { rows } = messageRows(conversations, ids);

  const callRows = CALLS.map((call) => {
    const conversation = conversations[call.conv];
    const caller = call.dir === 'out' ? ids.papa : ids[call.conv];
    const callee = call.dir === 'out' ? ids[call.conv] : ids.papa;
    const created = `now() - interval '${call.at}'`;
    const answered =
      call.status === 'ended' ? `now() - interval '${call.at}' + interval '3 seconds'` : 'NULL';
    const ended = call.status === 'ended' ? `now() - interval '${call.at}' + interval '${call.duration} seconds'` : created;
    return (
      `  (${sqlQuote(conversation)}, ${sqlQuote(caller)}, ${sqlQuote(callee)}, ${sqlQuote(call.kind)}, ` +
      `${sqlQuote(call.status)}, ${created}, ${answered}, ${ended}, ` +
      `${sqlQuote(ids.papa)}, ${sqlQuote(call.reason)}, ${call.duration})`
    );
  });

  const readUpdates = Object.entries(READS).map(([mark, clientId]) => {
    const [conversationKey, userKey] = mark.split(':');
    return `UPDATE conversation_members
   SET last_read_message_id = (SELECT id FROM messages
                                WHERE conversation_id = ${sqlQuote(conversations[conversationKey])}
                                  AND client_id = ${sqlQuote(clientId)}),
       last_read_at = (SELECT created_at FROM messages
                        WHERE conversation_id = ${sqlQuote(conversations[conversationKey])}
                          AND client_id = ${sqlQuote(clientId)})
 WHERE conversation_id = ${sqlQuote(conversations[conversationKey])}
   AND user_id = ${sqlQuote(ids[userKey])};`;
  });

  return `-- Сгенерировано web/tools/screenshots/seed-demo.mjs. Не редактируйте вручную.
BEGIN;

DELETE FROM calls
 WHERE caller_id IN (${userIds.map(sqlQuote).join(', ')})
    OR callee_id IN (${userIds.map(sqlQuote).join(', ')});

DELETE FROM messages WHERE conversation_id IN (${conversationIds.map(sqlQuote).join(', ')});

INSERT INTO messages (conversation_id, sender_id, kind, body, client_id, created_at) VALUES
${rows.join(',\n')};

INSERT INTO calls (conversation_id, caller_id, callee_id, kind, status,
                   created_at, answered_at, ended_at, ended_by, end_reason, duration_seconds) VALUES
${callRows.join(',\n')};

-- Активность диалогов и время создания: переписка выглядит как живая история.
${conversationIds
  .map((id) => `UPDATE conversations SET created_at = now() - interval '18 days' WHERE id = ${sqlQuote(id)};`)
  .join('\n')}
UPDATE conversations c
   SET last_message_at = (SELECT max(m.created_at) FROM messages m WHERE m.conversation_id = c.id)
 WHERE c.id IN (${conversationIds.map(sqlQuote).join(', ')});

${readUpdates.join('\n\n')}

-- Фото семьи лежат в web/public/avatars и отдаются dev-сервером.
${USERS.map(
  (user) =>
    `UPDATE users SET avatar_url = ${sqlQuote(`${WEB_ORIGIN}/avatars/${user.avatar}`)} WHERE id = ${sqlQuote(ids[user.key])};`,
).join('\n')}

UPDATE users SET last_seen_at = now() WHERE id IN (${userIds.map(sqlQuote).join(', ')});

COMMIT;
`;
}

async function main() {
  await waitForApi();
  console.log(`API: ${API}`);

  const users = {};
  for (const user of USERS) {
    const session = await ensureUser(user);
    users[user.key] = { ...session.user, token: session.access_token };
    console.log(`пользователь ${user.nickname} <${user.email}> ${session.user.id}`);
  }

  const conversations = {
    mama: await ensureDirect(users.papa.token, users.mama.id),
    misha: await ensureDirect(users.papa.token, users.misha.id),
    group: await ensureGroup(users.papa.token, [users.mama.id, users.misha.id]),
  };
  console.log('диалоги:', conversations);

  writeFileSync(OUTPUT, buildSql(conversations, users), 'utf8');
  console.log(`SQL записан: ${OUTPUT}`);
  console.log(`Демо-аккаунты: ${USERS.map((user) => user.email).join(', ')} · пароль ${PASSWORD}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
