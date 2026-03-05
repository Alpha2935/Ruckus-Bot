// src/last-seen.js
import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { logCommand } from './logger.js';
import { forceVisible } from './command-utils.js';

const lastSeen = new Map();

import { LASTSEEN_ALLOWED_ROLES, ROLE_ADMIN } from './config.js';

/** Utility: ensure nested map exists */
function ensureGuildMap(guildId) {
  if (!lastSeen.has(guildId)) lastSeen.set(guildId, new Map());
  return lastSeen.get(guildId);
}

/** Call this from client.on('messageCreate', ...) */
export async function onMessageSeen(message) {
  try {
    if (!message.guild) return;
    if (message.author.bot) return;
    if (!message.content?.length && message.attachments.size === 0) return; // ignore empties

    const gmap = ensureGuildMap(message.guild.id);
    gmap.set(message.author.id, {
      ts: Date.now(),
      channelId: message.channel.id,
    });
  } catch (e) {
    console.error('last-seen tracker error:', e);
  }
}

/** Slash definition */
export const lastSeenSlash = forceVisible(
  new SlashCommandBuilder()
    .setName('last-seen')
    .setDescription('👻 Show when and where a user was last seen chatting.')
    .addUserOption(opt =>
      opt.setName('target')
        .setDescription('Who do you want to check?')
        .setRequired(true)
    )
);

const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

/** Command handler */
export async function handleLastSeen(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'Use this in a server.', ephemeral: true });
  }

  // 🔐 Role gate: allowed roles OR Admin (or higher)
  the: {
  }
  const member = interaction.member;
  const adminRole = interaction.guild.roles.cache.get(ROLE_ADMIN);
  const isAdminOrHigher =
    adminRole ? member.roles.highest.position >= adminRole.position : false;

  if (!(hasAnyRole(member, LASTSEEN_ALLOWED_ROLES) || isAdminOrHigher)) {
    await interaction.reply({
      content: '❌ You don’t have permission to use **/last-seen**.',
      ephemeral: true,
    });
    return;
  }

  const target = interaction.options.getUser('target', true);
  const gmap = lastSeen.get(interaction.guildId);
  const entry = gmap?.get(target.id);

  if (!entry) {
    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle('👻 Where did they go?')
          .setDescription(`${target} hasn’t been spotted since I came online.`)
          .setColor(0x5865F2)
          .setFooter({ text: 'Tip: I only know about messages sent while I’m online.' })
      ]
    });
    try {
      await logCommand(interaction, {
        context: 'last-seen',
        targetId: target.id,
        found: false,
      });
    } catch { }
    return;
  }

  const unix = Math.floor(entry.ts / 1000);
  const channelMention = `<#${entry.channelId}>`;

  const embed = new EmbedBuilder()
    .setTitle('🕵️ Last Seen')
    .setDescription(
      `${target} was last seen in ${channelMention}\n` +
      `• **When:** <t:${unix}:F>  (**<t:${unix}:R>**)`
    )
    .setColor(0x00B2FF)
    .setTimestamp(entry.ts);

  await interaction.reply({ embeds: [embed] });

  try {
    await logCommand(interaction, {
      context: 'last-seen',
      targetId: target.id,
      lastSeenTs: entry.ts,
      channelId: entry.channelId,
      found: true,
    });
  } catch (e) {
    console.error('last-seen log failed:', e);
  }
}

export const _internal = { lastSeen };
