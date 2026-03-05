// src/shut.js
import { EmbedBuilder, PermissionsBitField, SlashCommandBuilder } from 'discord.js';
import { logCommand } from './logger.js';
import { forceVisible } from './command-utils.js';
import {
  SHUT_ALLOWED_ROLES, SHUT_IMMUNE_ROLES,
  ROLE_MUTED, ROLE_STAFF, ROLE_ADMIN,
} from './config.js';

const SHUT_COOLDOWN_MS = 5 * 60 * 1000;
const cooldowns = new Map();

function pickImmune(targetUser) {
  const msgs = [
    `Error 404: ${targetUser.username} too elite for your weak commands.`,
    `You really thought that would work? ${targetUser.username} just laughed in immunity.`,
    `${targetUser.username} looked at your shut attempt and said "nah, I'm premium".`
  ];
  return msgs[Math.floor(Math.random() * msgs.length)];
}

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

export const shutSlash = forceVisible(
  new SlashCommandBuilder()
    .setName('shut')
    .setDescription('Temporarily mute a member for 10–60 seconds.')
    .addUserOption(opt =>
      opt.setName('user')
        .setDescription('User to mute temporarily')
        .setRequired(true)
    )
);

export async function handleShut(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'Use this in a server.', ephemeral: true });
  }

  const invoker = interaction.member;
  const targetUser = interaction.options.getUser('user', true);

  // Who can use: allowed roles OR Admin+
  const adminRole = interaction.guild.roles.cache.get(ROLE_ADMIN);
  const isAdminOrHigher = adminRole
    ? (invoker.roles.highest?.position ?? 0) >= adminRole.position
    : false;

  if (!(hasAnyRole(invoker, SHUT_ALLOWED_ROLES) || isAdminOrHigher)) {
    return interaction.reply({
      content: '❌ You don’t have permission to use **/shut**.',
      ephemeral: true,
    });
  }

  // Cooldown
  const last = cooldowns.get(invoker.id) ?? 0, now = Date.now();
  if (now - last < SHUT_COOLDOWN_MS) {
    const remaining = Math.ceil((SHUT_COOLDOWN_MS - (now - last)) / 1000);
    return interaction.reply({ content: `Cooldown active. Try again in **${remaining}s**.`, ephemeral: true });
  }

  const targetMember = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
  if (!targetMember) return interaction.reply({ content: 'User not found.', ephemeral: true });

  // Immunities
  // Staff & above by role position
  const staffRole = interaction.guild.roles.cache.get(ROLE_STAFF);
  if (staffRole) {
    const targetPos = targetMember.roles.highest?.position ?? 0;
    if (targetPos >= staffRole.position) {
      // Cooldown NOT applied if blocked by immunity
      const embed = new EmbedBuilder()
        .setDescription(`Nice try, but <@${targetMember.id}> is **Staff** (or higher) and can't be muted with /shut.`)
        .setColor('#00FFFB');
      await interaction.reply({ embeds: [embed] });
      await logCommand(interaction, { targetId: targetMember.id, durationSec: 0 });
      return;
    }
  }

  // Extra immunity roles (configurable)
  if (hasAnyRole(targetMember, SHUT_IMMUNE_ROLES)) {
    // Cooldown NOT applied
    const embed = new EmbedBuilder().setDescription(pickImmune(targetUser)).setColor('#00FFFB');
    await interaction.reply({ embeds: [embed] });
    await logCommand(interaction, { targetId: targetMember.id, durationSec: 0 });
    return;
  }

  // Bot needs Manage Roles
  const me = await interaction.guild.members.fetchMe();
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
    return interaction.reply({ content: 'I need **Manage Roles**.', ephemeral: true });
  }

  const mutedRole = interaction.guild.roles.cache.get(ROLE_MUTED);
  if (!mutedRole) return interaction.reply({ content: 'Muted role not found.', ephemeral: true });

  // Hierarchy safety
  const myTopPos = me.roles.highest?.position ?? 0;
  const mutedPos = mutedRole.position ?? 0;
  const targetTop = targetMember.roles.highest?.position ?? 0;
  if (myTopPos <= mutedPos) {
    return interaction.reply({ content: 'My highest role must be **above** the Muted role. Move my role higher.', ephemeral: true });
  }
  if (myTopPos <= targetTop) {
    return interaction.reply({ content: 'I cannot modify that member due to role hierarchy. Move my role higher.', ephemeral: true });
  }

  const duration = rand(10, 60);
  const from = `<@${invoker.id}>`, to = `<@${targetMember.id}>`, t = `${duration}s`;
  const lines = [
    `${from} muted ${to} to save us from ${t} of NPC chatter`,
    `${from} said sybau and ${to} obeyed for ${t}`,
    `${to}'s ${t} mute wasn’t punishment, it was a public service — courtesy of ${from}🙏`,
    `${to}'s opinion got a ${t} cooldown — thanks to ${from}`
  ];
  const sentence = lines[Math.floor(Math.random() * lines.length)];

  try {
    await targetMember.roles.add(ROLE_MUTED, `Shut for ${duration}s`);
    cooldowns.set(invoker.id, now);

    const embed = new EmbedBuilder().setDescription(sentence).setColor('#00FFFB');
    await interaction.reply({ embeds: [embed] });

    await logCommand(interaction, { targetId: targetMember.id, durationSec: duration });

    setTimeout(async () => {
      try {
        const fresh = await interaction.guild.members.fetch(targetMember.id).catch(() => null);
        if (fresh?.roles.cache.has(ROLE_MUTED)) {
          await fresh.roles.remove(ROLE_MUTED, 'Timeout expired');
          const msg = await interaction.channel.send(`${fresh.user.tag} has been unmuted.`);
          setTimeout(() => msg.delete().catch(() => { }), 5000);
        }
      } catch { }
    }, duration * 1000);
  } catch {
    await interaction.reply({ content: 'Failed to mute. Check my permissions/role order.', ephemeral: true });
  }
}
