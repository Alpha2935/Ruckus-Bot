import { SlashCommandBuilder, EmbedBuilder, PermissionsBitField } from 'discord.js';
import { logCommand } from './logger.js';
import { XPBATTLE_LOSER_ROLE as ROLE_NO_XP, XPBATTLE_WINNER_ROLE as ROLE_10X_XP } from './config.js';
const COOLDOWN_MS = 5 * 60 * 1000;

const cooldowns = new Map();

export const xpBattleSlash = new SlashCommandBuilder()
  .setName('xpbattle')
  .setDescription('⚔️ Battle another user for XP rewards!')
  .addUserOption(opt => opt.setName('target').setDescription('The user you want to battle').setRequired(true));

export async function handleXpBattle(interaction) {
  if (!interaction.inGuild()) return interaction.reply({ content: 'Use this in a server.', ephemeral: true });

  const guild = interaction.guild, invoker = interaction.member;
  const targetUser = interaction.options.getUser('target', true);

  if (targetUser.bot) return interaction.reply({ content: 'You cannot battle a bot.', ephemeral: true });
  if (targetUser.id === invoker.id) return interaction.reply({ content: 'You cannot battle yourself.', ephemeral: true });

  const last = cooldowns.get(invoker.id) ?? 0, now = Date.now();
  if (now - last < COOLDOWN_MS) {
    const remaining = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
    return interaction.reply({ content: `⏳ Cooldown: try again in **${remaining}s**.`, ephemeral: true });
  }

  const me = await guild.members.fetchMe();
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles))
    return interaction.reply({ content: 'I need **Manage Roles** to assign XP roles.', ephemeral: true });

  const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
  if (!targetMember) return interaction.reply({ content: 'User not found in this server.', ephemeral: true });

  const winner = Math.random() < 0.5 ? invoker : targetMember;
  const loser = winner.id === invoker.id ? targetMember : invoker;

  try {
    await winner.roles.add(ROLE_10X_XP, 'XP Battle Winner (60s)');
    await loser.roles.add(ROLE_NO_XP, 'XP Battle Loser (60s)');

    const embed = new EmbedBuilder()
      .setTitle('⚔️ XP Battle ⚔️')
      .setDescription(`🎯 **${invoker.user.tag}** challenged **${targetUser.tag}**!\n\n🏆 Winner: **${winner.user.tag}** *(5x XP for 60s)*\n💀 Loser: **${loser.user.tag}** *(No XP for 1m)*`)
      .setColor('#FFD700');
    await interaction.reply({ embeds: [embed] });

    // log
    await logCommand(interaction, { targetId: targetUser.id });

    cooldowns.set(invoker.id, now);

    setTimeout(async () => {
      try {
        const fresh = await guild.members.fetch(winner.id).catch(() => null);
        if (fresh?.roles.cache.has(ROLE_10X_XP)) await fresh.roles.remove(ROLE_10X_XP, 'Winner bonus expired');
      } catch { }
    }, 60 * 1000);

    setTimeout(async () => {
      try {
        const fresh = await guild.members.fetch(loser.id).catch(() => null);
        if (fresh?.roles.cache.has(ROLE_NO_XP)) await fresh.roles.remove(ROLE_NO_XP, 'Loser penalty expired');
      } catch { }
    }, 60 * 1000);
  } catch (e) {
    console.error('xpbattle role error:', e);
    await interaction.reply({ content: 'Failed to assign roles. Check my role order/permissions.', ephemeral: true });
  }
}
