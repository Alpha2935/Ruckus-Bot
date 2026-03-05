import { SlashCommandBuilder, EmbedBuilder, PermissionsBitField } from 'discord.js';
import { logCommand } from './logger.js';
import {
  ROLE_MODERATOR, ROLE_ADMIN,
  BULLY_ALLOWED_ROLES, BULLY_IMMUNE_ROLES,
} from './config.js';

const MIN_DURATION_SEC = 30;
const MAX_DURATION_SEC = 90; // 30–90 seconds 
const START_COOLDOWN_MS = 5 * 60 * 1000;

// Who can USE the command
const CAN_USE_ROLE_IDS = BULLY_ALLOWED_ROLES;

// Who is IMMUNE from being targeted
const IMMUNE_ROLE_IDS = BULLY_IMMUNE_ROLES;

const activePranks = new Map();
const startCooldowns = new Map();

export const bullySlash = new SlashCommandBuilder()
  .setName('bully')
  .setDescription('😈 Delete all messages of a target user for 30–90 seconds.')
  .addUserOption(opt =>
    opt.setName('target')
      .setDescription('The user you want to bully')
      .setRequired(true)
  );

// helpers
const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const ensure = (gid) => (activePranks.has(gid) ? activePranks.get(gid) : (activePranks.set(gid, new Map()), activePranks.get(gid)));
const hasAnyRole = (member, roleIds) => roleIds.some(id => member.roles.cache.has(id));

export async function handleBully(interaction) {
  if (!interaction.inGuild()) return interaction.reply({ content: 'Must be used in a server.', ephemeral: true });

  const guildId = interaction.guildId;
  const invoker = interaction.member;
  const invokerId = invoker.id;
  const targetUser = interaction.options.getUser('target', true);

  if (targetUser.id === invokerId) return interaction.reply({ content: 'You cannot bully yourself.', ephemeral: true });
  if (targetUser.bot) return interaction.reply({ content: 'You cannot bully a bot.', ephemeral: true });

  // ✅ Who can use
  if (!hasAnyRole(invoker, CAN_USE_ROLE_IDS)) {
    return interaction.reply({ content: '🚫 You don’t have permission to use this command.', ephemeral: true });
  }

  const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
  if (!targetMember) return interaction.reply({ content: 'Target not found in this server.', ephemeral: true });

  // 🛡️ Explicit immunity list
  if (hasAnyRole(targetMember, IMMUNE_ROLE_IDS)) {
    return interaction.reply({
      content: `🚫 ${targetUser.tag} is immune (protected role).`,
      ephemeral: true
    });
  }

  // 🛡️ Moderator-only immunity (no more "or higher")
  const modRole = interaction.guild.roles.cache.get(ROLE_MODERATOR);
  if (modRole && targetMember.roles.cache.has(ROLE_MODERATOR)) {
    return interaction.reply({
      content: `🚫 ${targetUser.tag} is a Moderator and cannot be bullied.`,
      ephemeral: true
    });
  }

  // cooldown per invoker
  const last = startCooldowns.get(invokerId) ?? 0, now = Date.now();
  if (now - last < START_COOLDOWN_MS) {
    const remaining = Math.ceil((START_COOLDOWN_MS - (now - last)) / 1000);
    return interaction.reply({ content: `⏳ Wait **${remaining}s** before using again.`, ephemeral: true });
  }

  // bot perms
  const me = await interaction.guild.members.fetchMe();
  if (!me.permissions.has(PermissionsBitField.Flags.ManageMessages))
    return interaction.reply({ content: 'I need **Manage Messages** permission.', ephemeral: true });

  // already active for target?
  const map = ensure(guildId);
  if (map.has(targetUser.id))
    return interaction.reply({ content: `${targetUser.username} is already being bullied.`, ephemeral: true });

  const duration = rand(MIN_DURATION_SEC, MAX_DURATION_SEC);
  const expiresAt = Date.now() + duration * 1000;

  const timeout = setTimeout(async () => {
    map.delete(targetUser.id);
    try {
      const msg = await interaction.channel.send(`${targetUser.tag} is no longer being bullied 🎉`);
      setTimeout(() => msg.delete().catch(() => { }), 5000);
    } catch { }
  }, duration * 1000);

  map.set(targetUser.id, { expiresAt, timeout, startedBy: invokerId });
  startCooldowns.set(invokerId, Date.now());

  const embed = new EmbedBuilder()
    .setTitle('😈 Bully Mode Activated!')
    .setDescription(`${interaction.user.tag} is bullying ${targetUser.tag} — their messages will be deleted for **${duration}s**!`)
    .setColor('#FF5555');

  await interaction.reply({ embeds: [embed] });

  await logCommand(interaction, { targetId: targetUser.id, durationSec: duration });
}

export async function onMessageCreate(message) {
  try {
    if (!message.guild || message.author.bot) return;
    const map = activePranks.get(message.guild.id);
    if (!map) return;
    const entry = map.get(message.author.id);
    if (!entry) return;

    if (Date.now() > entry.expiresAt) {
      clearTimeout(entry.timeout);
      map.delete(message.author.id);
      return;
    }

    const me = await message.guild.members.fetchMe();
    if (!me.permissions.has(PermissionsBitField.Flags.ManageMessages)) return;

    await message.delete().catch(() => { });
  } catch (e) { console.error('onMessageCreate bully error:', e); }
}
