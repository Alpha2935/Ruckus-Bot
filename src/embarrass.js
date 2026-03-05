import { SlashCommandBuilder, PermissionsBitField, EmbedBuilder } from 'discord.js';
import { logCommand } from './logger.js';
import {
  EMBARRASS_ROLE_POOL as EMBARRASSING_ROLES,
  EMBARRASS_ALLOWED_ROLES,
  EMBARRASS_IMMUNE_ROLES,
  ROLE_ADMIN, ROLE_STAFF,
} from './config.js';

/** Durations */
const DURATION_MS = 24 * 60 * 60 * 1000;        // 24 hours
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;    // 7 days

/** invokerId -> lastUsedTimestamp */
const cooldowns = new Map();

export const embarrassSlash = new SlashCommandBuilder()
  .setName('embarrass')
  .setDescription('Give a target a single random role from a set for 24 hours.')
  .addUserOption(opt =>
    opt.setName('target')
      .setDescription('The user to receive a random embarrassing role')
      .setRequired(true)
  );

const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

export async function handleEmbarrass(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'Use this in a server.', ephemeral: true });
  }

  const invoker = interaction.member;
  const guild = interaction.guild;
  const targetUser = interaction.options.getUser('target', true);

  // ✅ Role restriction: allowed roles or Admin
  if (!hasAnyRole(invoker, EMBARRASS_ALLOWED_ROLES) && !invoker.roles.cache.has(ROLE_ADMIN)) {
    return interaction.reply({
      content: '🚫 You don't have permission to use this command.',
      ephemeral: true
    });
  }

  // basic sanity
  if (targetUser.bot) return interaction.reply({ content: 'You cannot use this on bots.', ephemeral: true });
  const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
  if (!targetMember) return interaction.reply({ content: 'Target not found in this server.', ephemeral: true });

  // Staff & higher immunity
  const staffRole = guild.roles.cache.get(ROLE_STAFF);
  if (staffRole) {
    const targetPos = targetMember.roles.highest?.position ?? 0;
    if (targetMember.roles.cache.has(ROLE_STAFF) || targetPos >= staffRole.position) {
      return interaction.reply({
        content: `🛡️ <@${targetMember.id}> is **Staff** or higher and is immune to /embarrass.`,
        ephemeral: true
      });
    }
  }

  // cooldown check (7 days per invoker)
  const last = cooldowns.get(invoker.id) ?? 0;
  const now = Date.now();
  if (now - last < COOLDOWN_MS) {
    const remainingSec = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
    return interaction.reply({
      content: `⏳ You can use **/embarrass** again in **${remainingSec}s**.`,
      ephemeral: true
    });
  }

  // Bot permissions / hierarchy
  const me = await guild.members.fetchMe();
  if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
    return interaction.reply({ content: 'I need **Manage Roles** to do that.', ephemeral: true });
  }

  // Choose a role that the bot can actually assign (my top role must be higher)
  const assignable = EMBARRASSING_ROLES
    .map(id => guild.roles.cache.get(id))
    .filter(r => !!r && me.roles.highest.position > r.position);

  if (assignable.length === 0) {
    return interaction.reply({
      content: 'I cannot assign any of the configured roles due to role hierarchy. Move my highest role above them.',
      ephemeral: true
    });
  }

  // Remove any existing embarrassing role first, so target ends up with exactly one
  const existing = EMBARRASSING_ROLES.filter(id => targetMember.roles.cache.has(id));
  try {
    if (existing.length) {
      await targetMember.roles.remove(existing, 'embarrass: ensure single role from pool');
    }
  } catch {
    // ignore; continue
  }

  const chosen = pickOne(assignable);
  try {
    await targetMember.roles.add(chosen.id, `embarrass by ${invoker.user.tag} for 24h`);

    // success reply
    const embed = new EmbedBuilder()
      .setTitle('🎲 Random Role Applied!')
      .setDescription(`<@${targetMember.id}> has been given **${chosen.name}** for **24 hours**.`)
      .setColor('#00FF88');
    await interaction.reply({ embeds: [embed] });

    // set invoker cooldown AFTER success
    cooldowns.set(invoker.id, now);

    // schedule removal after 24h
    setTimeout(async () => {
      try {
        const fresh = await guild.members.fetch(targetMember.id).catch(() => null);
        if (fresh?.roles.cache.has(chosen.id)) {
          await fresh.roles.remove(chosen.id, 'embarrass expired (24h)');
          // optional: message feedback that auto-deletes
          const msg = await interaction.channel.send(
            `⏲️ The **${chosen.name}** role has been removed from ${fresh.user.tag}.`
          ).catch(() => null);
          if (msg) setTimeout(() => msg.delete().catch(() => { }), 5000);
        }
      } catch { }
    }, DURATION_MS);

    // optional centralized log (if you use logger.js)
    try {
      await logCommand?.(interaction, {
        targetId: targetMember.id,
        roleId: chosen.id,
        durationSec: Math.floor(DURATION_MS / 1000),
      });
    } catch { }

  } catch (e) {
    console.error('embarrass error:', e);
    await interaction.reply({
      content: 'Failed to assign the random role. Check my permissions and role order.',
      ephemeral: true
    });
  }
}
