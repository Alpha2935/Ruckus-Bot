// src/hellban.js
import { SlashCommandBuilder, EmbedBuilder, PermissionsBitField } from 'discord.js';
import { logCommand } from './logger.js';
import { forceVisible } from './command-utils.js';
import {
  ROLE_STAFF, ROLE_ADMIN,
  HELL_ROLE_ID, HELL_CHANNEL_ID,
  HELLBAN_ALLOWED_ROLES,
} from './config.js';

export const hellbanSlash = forceVisible(
  new SlashCommandBuilder()
    .setName('hell-ban')
    .setDescription('🔥 Send someone to Hell (temporary channel prison).')
    .addUserOption(opt =>
      opt.setName('target')
        .setDescription('Who to send to Hell')
        .setRequired(true)
    )
);
const MIN_DURATION = 60; // seconds
const MAX_DURATION = 90; // seconds

// ⏳ 10 minute cooldown per user
const COOLDOWN_MS = 10 * 60 * 1000;
const hellbanCooldowns = new Map(); // userId -> timestamp (ms) when they can use again

const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

export async function handleHellBan(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'This command must be used in a server.', ephemeral: true });
  }

  await interaction.deferReply();

  // 🔐 USAGE ROLE CHECK: Allowed roles OR Admin (or higher) may invoke
  const member = interaction.member;
  const adminRole = interaction.guild.roles.cache.get(ROLE_ADMIN);
  const isAdminOrHigher = adminRole ? member.roles.highest.position >= adminRole.position : false;

  if (!(hasAnyRole(member, HELLBAN_ALLOWED_ROLES) || isAdminOrHigher)) {
    await interaction.followUp({ content: '❌ You don't have permission to use **/hell-ban**.', ephemeral: true });
  return;
}

// ⏳ COOLDOWN CHECK (10 minutes per user)
const now = Date.now();
const cooldownUntil = hellbanCooldowns.get(interaction.user.id) ?? 0;

if (cooldownUntil > now) {
  const ts = Math.floor(cooldownUntil / 1000);
  await interaction.followUp({
    content: `⏳ You’ve already used **/hell-ban** recently. You can use it again <t:${ts}:R> (<t:${ts}:f>).`,
    ephemeral: true,
  });
  return;
}

// Set new cooldown LATER (only on success/initiation)
// hellbanCooldowns.set(interaction.user.id, now + COOLDOWN_MS);

const guild = interaction.guild;
const me = await guild.members.fetchMe();

if (!me.permissions.has([PermissionsBitField.Flags.ManageRoles, PermissionsBitField.Flags.ManageChannels])) {
  await interaction.followUp({ content: 'I need **Manage Roles** and **Manage Channels** permissions to perform Hell-bans.', ephemeral: true });
  return;
}

const targetUser = interaction.options.getUser('target', true);
const duration = Math.floor(Math.random() * (MAX_DURATION - MIN_DURATION + 1)) + MIN_DURATION;

const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
if (!targetMember) {
  await interaction.followUp({ content: 'Could not find that member in this guild.', ephemeral: true });
  return;
}

// 🛡️ TARGET IMMUNITY: ONLY Staff role is immune
const staffRole = guild.roles.cache.get(ROLE_STAFF);
if (staffRole && targetMember.roles.cache.has(ROLE_STAFF)) {
  await interaction.followUp({ content: `🛡️ <@${targetMember.id}> is **Staff** and is immune to /hell-ban.`, ephemeral: true });
  return;
}

// Bot hierarchy safety
if (targetMember.roles.highest.position >= me.roles.highest.position) {
  await interaction.followUp({ content: 'I cannot hell-ban this user due to role hierarchy.', ephemeral: true });
  return;
}

const hellRole = guild.roles.cache.get(HELL_ROLE_ID);
const hellChannel = await guild.channels.fetch(HELL_CHANNEL_ID).catch(() => null);

if (!hellRole || !hellChannel?.isTextBased?.()) {
  await interaction.followUp({ content: 'Hell role or Hell channel is missing or invalid. Check the IDs in the config.', ephemeral: true });
  return;
}

const channels = await guild.channels.fetch();
const editedChannelIds = [];

// ✅ Validation passed, Apply Cooldown NOW
hellbanCooldowns.set(interaction.user.id, now + COOLDOWN_MS);

try {
  // Add Hell role first
  await targetMember.roles.add(HELL_ROLE_ID, `Hell-ban applied by ${interaction.user.tag}`).catch(() => { });

  // Run all channel overwrites in parallel
  const overwritePromises = [];
  for (const [, ch] of channels) {
    if (!ch?.isTextBased?.()) continue;

    if (ch.id === HELL_CHANNEL_ID) {
      overwritePromises.push(
        ch.permissionOverwrites.edit(targetMember.id, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
        }, { reason: `Hell-ban: allow ${targetMember.id}` })
          .then(() => editedChannelIds.push(ch.id))
          .catch(() => { })
      );
    } else {
      overwritePromises.push(
        ch.permissionOverwrites.edit(targetMember.id, {
          ViewChannel: false,
        }, { reason: `Hell-ban: deny ${targetMember.id}` })
          .then(() => editedChannelIds.push(ch.id))
          .catch(() => { })
      );
    }
  }

  await Promise.allSettled(overwritePromises);

  const embed = new EmbedBuilder()
    .setTitle('🔥 HELL BAN INITIATED 🔥')
    .setDescription(`<@${targetUser.id}> has been sent to Hell for **${duration}s**. They can only see <#${HELL_CHANNEL_ID}> for the duration.`)
    .setColor(0xDD2E44)
    .setTimestamp();

  await interaction.followUp({ embeds: [embed] });

  const spamInterval = setInterval(() => {
    hellChannel.send(`🔥 <@${targetUser.id}> YOU ARE IN HELL 🔥`).catch(() => { });
  }, 5000);

  try {
    await logCommand?.(interaction, {
      context: 'hell-ban',
      outcome: 'started',
      targetId: targetUser.id,
      duration,
    });
  } catch { }

  setTimeout(async () => {
    clearInterval(spamInterval);

    try { await targetMember.roles.remove(HELL_ROLE_ID, 'Hell-ban expired'); } catch { }

    const cleanupPromises = editedChannelIds.map(chId =>
      guild.channels.fetch(chId)
        .then(ch => ch?.permissionOverwrites.delete(targetMember.id).catch(() => { }))
        .catch(() => { })
    );
    await Promise.allSettled(cleanupPromises);

    try { await hellChannel.permissionOverwrites.edit(targetMember.id, { ViewChannel: false }).catch(() => { }); } catch { }

    try {
      const note = await hellChannel.send(`<@${targetUser.id}> has been released from Hell.`).catch(() => null);
      if (note) setTimeout(() => note.delete().catch(() => { }), 5000);
    } catch { }

    try {
      await logCommand?.(interaction, {
        context: 'hell-ban',
        outcome: 'released',
        targetId: targetUser.id,
        duration,
      });
    } catch { }
  }, duration * 1000);

} catch (err) {
  console.error('handleHellBan error:', err);
  await interaction.followUp({ content: 'An error occurred while applying the Hell-ban. Check bot permissions & role hierarchy.', ephemeral: true });

  try {
    for (const chId of editedChannelIds) {
      const ch = await guild.channels.fetch(chId).catch(() => null);
      if (!ch) continue;
      await ch.permissionOverwrites.delete(targetMember.id).catch(() => { });
    }
    await targetMember.roles.remove(HELL_ROLE_ID).catch(() => { });
  } catch { }
}
}
