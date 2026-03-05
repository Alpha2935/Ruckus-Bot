
import {
  SlashCommandBuilder,
  EmbedBuilder,
  ChannelType,
} from 'discord.js';
import { logCommand } from './logger.js';

// ===== In-memory state =====
const activeChains = new Map();      // channelId -> state
const leaderboards = new Map();      // channelId -> { bestLength, lastWinners }
const lastStarts = new Map();        // channelId -> timestamp

const CHANNEL_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
const DEFAULT_TIMEOUT_SEC = 120, MIN_TIMEOUT_SEC = 30, MAX_TIMEOUT_SEC = 900;
const DEFAULT_MAXLEN = 15, MIN_MAXLEN = 5, MAX_MAXLEN = 200;

const POSITIVE_WORDS = [
  'good','great','amazing','awesome','beautiful','handsome','smart','genius','kind','nice','cool',
  'epic','legend','talented','fire','based','gorgeous','brilliant','wonderful','incredible','cute',
  'respect','admire','fantastic','splendid','impressive','chad','queen','king','goat','sweet',
  'helpful','wholesome','pog','elite','solid'
].map(w => w.toLowerCase());

const hasCompliment = (text) => {
  const s = (text||'').toLowerCase();
  return POSITIVE_WORDS.some(w => s.includes(w));
};

// ---------- COMMAND EXPORT ----------
export const complimentChainSlash = new SlashCommandBuilder()
  .setName('compliment-chain')
  .setDescription('Start or view the compliment chain in this channel.')
  .addSubcommand(sc =>
    sc.setName('start')
      .setDescription('Each reply must compliment the previous user.')
      .addIntegerOption(opt =>
        opt.setName('timeout')
          .setDescription(`Duration in seconds (${MIN_TIMEOUT_SEC}-${MAX_TIMEOUT_SEC})`)
          .setMinValue(MIN_TIMEOUT_SEC).setMaxValue(MAX_TIMEOUT_SEC)
      )
      .addIntegerOption(opt =>
        opt.setName('maxlength')
          .setDescription(`Max valid compliments (${MIN_MAXLEN}-${MAX_MAXLEN})`)
          .setMinValue(MIN_MAXLEN).setMaxValue(MAX_MAXLEN)
      )
  )
  .addSubcommand(sc =>
    sc.setName('stats')
      .setDescription('Show best compliment chain in this channel.')
  );

// ---------- HANDLER EXPORT ----------
export async function handleComplimentChain(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Use this in a server channel.', ephemeral: true });
    return;
  }

  const sub = interaction.options.getSubcommand();
  if (sub === 'stats') {
    await showStats(interaction);
    try { await logCommand?.(interaction, {}); } catch {}
    return;
  }

  // sub === 'start'
  const channel = interaction.channel;
  if (!channel || channel.type !== ChannelType.GuildText) {
    await interaction.reply({ content: 'This command works only in a text channel.', ephemeral: true });
    return;
  }

  // per-channel cooldown
  const last = lastStarts.get(channel.id) ?? 0;
  const now = Date.now();
  if (now - last < CHANNEL_COOLDOWN_MS) {
    const remain = Math.ceil((CHANNEL_COOLDOWN_MS - (now - last)) / 1000);
    await interaction.reply({ content: `⏳ This channel is on cooldown for **${remain}s**.`, ephemeral: true });
    return;
  }

  if (activeChains.has(channel.id)) {
    await interaction.reply({ content: 'There is already an active compliment chain here.', ephemeral: true });
    return;
  }

  const timeoutSec = interaction.options.getInteger('timeout') ?? DEFAULT_TIMEOUT_SEC;
  const maxLen     = interaction.options.getInteger('maxlength') ?? DEFAULT_MAXLEN;

  const starterId = interaction.user.id;
  const state = {
    channelId: channel.id,
    guildId: interaction.guildId,
    startedBy: starterId,
    expectedTargetId: starterId,  // first compliment must mention the starter
    lastAuthorId: null,
    count: 0,
    maxLen,
    endsAt: now + timeoutSec * 1000,
    endTimer: null,
    ended: false,
  };

  state.endTimer = setTimeout(() => endChain(channel, state, '⏰ Time’s up!'), timeoutSec * 1000);
  activeChains.set(channel.id, state);
  lastStarts.set(channel.id, now);

  const embed = new EmbedBuilder()
    .setTitle('💬 Compliment Chain Started!')
    .setColor(0x00bfff)
    .setDescription(
      `Rules:\n` +
      `• First compliment must **mention** <@${starterId}> and include a positive phrase.\n` +
      `• Each next compliment must **mention the previous speaker** (no self-compliments).\n` +
      `• Ends at **${maxLen}** valid compliments or in **${timeoutSec}s**.\n\n` +
      `Start now!`
    )
    .addFields(
      { name: 'Started by', value: `<@${starterId}>`, inline: true },
      { name: 'Max Length', value: String(maxLen), inline: true },
      { name: 'Timeout', value: `${timeoutSec}s`, inline: true }
    )
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
  try { await logCommand?.(interaction, { timeoutSec, maxLen }); } catch {}
}

// ---------- MESSAGE HOOK EXPORT ----------
export async function onComplimentMessage(message) {
  try {
    if (!message.guild || message.author.bot) return;
    const state = activeChains.get(message.channel.id);
    if (!state || state.ended) return;

    // ignore commands or empty
    if (!message.content || message.content.startsWith('/')) return;

    // must mention exactly one user — the expected target
    const mentions = [...message.mentions.users.values()];
    if (mentions.length !== 1) return;

    const mentioned = mentions[0];
    if (mentioned.id !== state.expectedTargetId) {
      const warn = await message.reply({
        content: `⚠️ Wrong target. You must compliment <@${state.expectedTargetId}>.`,
        allowedMentions: { parse: [] }
      }).catch(() => null);
      if (warn) setTimeout(() => warn.delete().catch(() => {}), 4000);
      return;
    }

    // no self compliment
    if (message.author.id === mentioned.id) {
      const warn = await message.reply({
        content: `🚫 No self-compliments. Mention someone else.`,
        allowedMentions: { parse: [] }
      }).catch(() => null);
      if (warn) setTimeout(() => warn.delete().catch(() => {}), 4000);
      return;
    }

    // must include a compliment-ish word
    if (!hasCompliment(message.content)) {
      const warn = await message.reply({
        content: `💡 Add a compliment (e.g. "awesome", "legend", "smart", "beautiful", "goat", etc.)`,
        allowedMentions: { parse: [] }
      }).catch(() => null);
      if (warn) setTimeout(() => warn.delete().catch(() => {}), 4000);
      return;
    }

    // valid link
    state.count += 1;
    state.lastAuthorId = message.author.id;
    state.expectedTargetId = message.author.id; // next must compliment current author
    await message.react('✅').catch(() => null);

    if (state.count >= state.maxLen) {
      await endChain(message.channel, state, '🏁 Chain complete — max length reached!');
    }
  } catch (e) {
    console.error('compliment-chain onMessage error:', e);
  }
}

// ---------- helpers ----------
async function showStats(interaction) {
  const lb = leaderboards.get(interaction.channelId);
  const best = lb?.bestLength ?? 0;
  const winnersList = lb?.lastWinners?.length
    ? lb.lastWinners.map(id => `<@${id}>`).join(' → ')
    : '—';

  const embed = new EmbedBuilder()
    .setTitle('🏆 Compliment Chain — Channel Stats')
    .setColor(0xFFD700)
    .addFields(
      { name: 'Best Length', value: String(best), inline: true },
      { name: 'Last Winners Path', value: winnersList, inline: false }
    )
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

async function endChain(channel, state, reasonText) {
  if (state.ended) return;
  state.ended = true;
  if (state.endTimer) clearTimeout(state.endTimer);
  activeChains.delete(state.channelId);

  const lb = leaderboards.get(state.channelId) ?? { bestLength: 0, lastWinners: [] };
  const pathDisplay = `<@${state.startedBy}> → <@${state.lastAuthorId ?? state.startedBy}>`;
  if (state.count > lb.bestLength) {
    lb.bestLength = state.count;
    lb.lastWinners = [state.startedBy, state.lastAuthorId].filter(Boolean);
  }
  leaderboards.set(state.channelId, lb);

  try {
    const embed = new EmbedBuilder()
      .setTitle('🎉 Compliment Chain Finished')
      .setColor(0x43B581)
      .setDescription(`${reasonText}`)
      .addFields(
        { name: 'Total Valid Compliments', value: String(state.count), inline: true },
        { name: 'Path', value: pathDisplay, inline: false }
      )
      .setTimestamp();
    await channel.send({ embeds: [embed] });
  } catch {}
}
