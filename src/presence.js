// src/presence.js
import { ActivityType } from 'discord.js';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const pkg = require('../package.json');

const BRAND = {
  baseStatus: 'online',
  twitchUrl: null, // set if you want to stream
};

function makeActivities(client) {
  const guilds = client.guilds.cache.size;

  return [
    // Core fun vibes
    { type: ActivityType.Playing, name: 'pranks, roles & surprises 🔄' },
    { type: ActivityType.Playing, name: 'bringing chaos & charm ✨' },
    { type: ActivityType.Watching, name: `${guilds} servers 🚀` },
    { type: ActivityType.Listening, name: 'friendly banter & laughs 🎉' },
    { type: ActivityType.Competing, name: 'quick battles & mini-games ⚔️' },
    { type: ActivityType.Listening, name: 'the server gossip 🗣️' },
    { type: ActivityType.Watching, name: 'you chat 💬' },
    { type: ActivityType.Watching, name: 'you lurk 🫣' },
    { type: ActivityType.Listening, name: 'your yap 🥱' },
    { type: ActivityType.Competing, name: 'events ⚔️' },
    { type: ActivityType.Playing, name: '🐸 rocking the headset like a pro 🎧' },
    { type: ActivityType.Playing, name: 'with /help 📖' },
    { type: ActivityType.Watching, name: 'for troublemakers 👀' },
    { type: ActivityType.Listening, name: 'slash commands 🎧' },

    // About-me inspired extras
    { type: ActivityType.Playing, name: 'keeping chats playful 💬' },
    { type: ActivityType.Listening, name: 'servers come alive 🌟' },
    { type: ActivityType.Watching, name: 'memories being made 📖' },
    { type: ActivityType.Playing, name: 'your go-to fun hub 🎮' },
    { type: ActivityType.Playing, name: `v${pkg.version || '1.0.0'} • powering fun ⚡` },

    // Utility side
    { type: ActivityType.Listening, name: 'last seen & logs 🧾' },
    { type: ActivityType.Watching, name: 'tidy announcements 📢' },
    { type: ActivityType.Playing, name: 'organizing giveaways 🎁' },
    { type: ActivityType.Playing, name: 'safe tools for staff 🔒' },
  ];
}

export function initPresence(client) {
  let i = 0;

  const updatePresence = () => {
    const list = makeActivities(client);
    const next = list[i % list.length];
    client.user.setPresence({ activities: [next], status: BRAND.baseStatus });
    i++;
  };

  updatePresence();
  const interval = setInterval(updatePresence, 30_000);

  client.on('guildCreate', updatePresence);
  client.on('guildDelete', updatePresence);

  const stop = () => clearInterval(interval);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

// Optional helpers
export async function maintenanceOn(client) {
  await client.user.setPresence({
    activities: [{ type: ActivityType.Playing, name: 'undergoing updates 🔧' }],
    status: 'dnd',
  });
}

export async function maintenanceOff(client) {
  await client.user.setPresence({
    activities: [{ type: ActivityType.Playing, name: 'back to fun & games 🎮' }],
    status: 'online',
  });
}
