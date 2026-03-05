// src/expose.js
import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { logCommand } from './logger.js';
import { forceVisible } from './command-utils.js';
import { EXPOSE_ALLOWED_ROLES, ROLE_ADMIN } from './config.js';

export const exposeSlash = forceVisible(
  new SlashCommandBuilder()
    .setName('expose')
    .setDescription('📸 Expose a user with a random funny "secret" (playful, not serious).')
    .addUserOption(opt =>
      opt.setName('target')
        .setDescription('Who are we exposing (for fun)?')
        .setRequired(true)
    )
);

// Cooldown (20s per invoker)
const COOLDOWN_MS = 20_000;
const cooldowns = new Map();

const TEMPLATES = [
  'Insider leak: <user> googles how to talk to women. 💬',
  'Report: <user> laughs at their own /bully attempts. 😈',
  'Top secret: <user> once tried to microwave a fork. 🍴',
  'Sources say: <user> has a foot fetish. 🦶',
  'Word on the street: <user> still gets nervous saying "hi". 💦',
  'Insider leak: <user> got rejected by a ChatGPT. 🤖',
  'Anonymous tip: <user> is a closet furry. 🦊',
  'Confidential: <user> sleeps with a teddy bear. 🧸',
  'FYI: <user>'s personality is "pls unban me". 🔨',
  'Leak: <user> still watches cartoons. 🐭',
  'Top Secret: <user> gets bullied by their pet. 🐕',
  'Rumor: <user> joins Zoom calls with pajama pants. 🩲',
  'Rumor has it: <user> talks to NPCs like they\'re real. 🎮',
  'Hot scoop: <user> flirted with a Discord bot and still got friend-zoned.',
  'Uncovered: <user> is a background character in their own situationship. 😔',
  'Alert: <user> got clapped by a side quest NPC. 💥',
];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

export async function handleExpose(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Use this in a server.', ephemeral: true });
    return;
  }

  // 🔐 Role gate: allowed roles OR Admin (or higher)
  const member = interaction.member;
  const adminRole = interaction.guild.roles.cache.get(ROLE_ADMIN);
  const isAdminOrHigher =
    adminRole ? member.roles.highest.position >= adminRole.position : false;

  if (!(hasAnyRole(member, EXPOSE_ALLOWED_ROLES) || isAdminOrHigher)) {
    await interaction.reply({
      content: '❌ You don\'t have permission to use **/expose**.',
      ephemeral: true,
    });
    return;
  }

  const invoker = interaction.user;
  const invokerId = invoker.id;
  const target = interaction.options.getUser('target', true);

  if (target.bot) {
    await interaction.reply({ content: 'Bots are unexposable (for now).', ephemeral: true });
    return;
  }
  if (target.id === invokerId) {
    await interaction.reply({ content: 'Self-exposure? Bold. Try someone else!', ephemeral: true });
    return;
  }

  // Cooldown check
  const last = cooldowns.get(invokerId) ?? 0;
  const now = Date.now();
  if (now - last < COOLDOWN_MS) {
    const remaining = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
    await interaction.reply({ content: `⏳ Cooldown: try again in **${remaining}s**.`, ephemeral: true });
    return;
  }
  cooldowns.set(invokerId, now);

  const line = pick(TEMPLATES).replaceAll('<user>', `<@${target.id}>`);

  const embed = new EmbedBuilder()
    .setTitle('🕵️ Exposed!')
    .setDescription(line)
    .setColor(0xFF0000)
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });

  try {
    await logCommand(interaction, {
      context: 'expose',
      targetId: target.id,
      details: { line }
    });
  } catch (e) {
    console.error('Expose log failed:', e);
  }
}
