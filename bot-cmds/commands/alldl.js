import axios from 'axios';

const API = 'https://mediadlapi.vercel.app/api/alldownloader';
const MAX = 45 * 1024 * 1024;
const SITES = /(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|twitter\.com|\/\/(www\.)?x\.com|pinterest\.com|pin\.it|capcut\.com|spotify\.com|soundcloud\.com|mediafire\.com|drive\.google\.com)/i;

export const meta = {
  name: 'alldl',
  version: '3.0.0',
  aliases: [],
  description: 'Download supported media links and send the media here.',
  author: 'SIFAT',
  prefix: 'both',
  category: 'media',
  type: 'anyone',
  cooldown: 5,
  guide: ['<media URL> - Download supported media and send it here.']
};

const getUrl = (text) => String(text ?? '').match(/https?:\/\/[^\s<>"']+/i)?.[0];

function findLinks(data, key = '', links = []) {
  if (typeof data === 'string') {
    if (data.startsWith('http') && !/thumb|cover|avatar|poster|icon|source|input/i.test(key)) links.push(data);
  } else if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) findLinks(v, Array.isArray(data) ? key : k, links);
  }
  return links;
}

const react = (bot, msg, emoji) =>
  bot?.setMessageReaction?.(msg.chat.id, msg.message_id, { reaction: [{ type: 'emoji', emoji }] })?.catch(() => {});

async function retry(task, times = 3) {
  for (let i = 1; ; i++) {
    try {
      return await task();
    } catch (error) {
      if (i >= times) throw error;
      await new Promise((resolve) => setTimeout(resolve, i * 1000));
    }
  }
}

async function send(response, url) {
  const { data, headers } = await axios.get(url, { responseType: 'stream', timeout: 60000 });
  const type = String(headers['content-type']);
  if (type.includes('text/html') || type.includes('json') || Number(headers['content-length']) > MAX) {
    data.destroy();
    throw new Error('File invalid or larger than 45MB');
  }
  if (type.startsWith('video')) return response.video(data, { filename: 'alldl.mp4', supports_streaming: true });
  if (type.startsWith('audio')) return response.audio(data, { filename: 'alldl.mp3' });
  if (type.startsWith('image')) return response.photo(data, { filename: 'alldl.jpg' });
  return response.document(data, { filename: 'alldl.mp4' });
}

export async function onStart({ bot, msg, args, response }) {
  const url = getUrl(args?.join(' ')) || getUrl(msg.reply_to_message?.text ?? msg.reply_to_message?.caption);
  if (!url) return response.reply('Link dao, othoba link e reply koro.');

  await react(bot, msg, '👀');
  const status = await response.reply('⬇️ Downloading...');
  try {
    const links = await retry(async () => {
      const { data } = await axios.get(API, { params: { q: url }, timeout: 60000 });
      const found = findLinks(data).filter((link) => link !== url);
      if (!found.length) throw new Error(data?.message || 'Media paoa jayni');
      return found.slice(0, 4);
    });

    let lastError;
    for (const link of links) {
      try {
        await retry(() => send(response, link), 2);
        await react(bot, msg, '👍');
        return response.editText(status, '✅ Done');
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  } catch (error) {
    await react(bot, msg, '👎');
    return response.editText(status, `❌ ${error.response?.data?.message || error.message}`);
  }
}

export async function onChat({ bot, msg, response }) {
  const url = getUrl(msg?.text ?? msg?.caption);
  if (!url || msg.from?.is_bot || !SITES.test(url) || /^\/?alldl\b/i.test(msg.text ?? '')) return true;
  await onStart({ bot, msg, args: [url], response });
  return false;
}
