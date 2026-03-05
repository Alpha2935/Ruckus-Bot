// src/gdono.js — Dank Memer: Giveaway donation ping
import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { logCommand } from './logger.js';
import { safeAck } from './interaction-utils.js';
import { GIVEAWAY_MANAGER_ROLE_ID, GIVEAWAY_DONATIONS_CHANNEL_ID } from './config.js';

export const gdonoSlash = new SlashCommandBuilder()
  .setName('gdono')
  .setDescription('Notify Giveaway Managers about a giveaway donation.')
  .addStringOption(o => o.setName('prize').setDescription('Prize (e.g., 100m, 1b, 1x Item Name)').setRequired(true))
  .addStringOption(o => o.setName('duration').setDescription('Duration (e.g., 24h, 3d, Sept 30 6pm IST)').setRequired(true))
  .addStringOption(o => o.setName('message').setDescription('Optional note').setRequired(false))
  .addStringOption(o => o.setName('requirement').setDescription('Optional requirement').setRequired(false))
  .setDefaultMemberPermissions(null)
  .setDMPermission(false);

export async function handleGdono(interaction) {
  const ack = await safeAck(interaction, 'Posting your giveaway donation...');
  if (!ack.ok) return;

  try {
    const guild = interaction.guild;
    const user = interaction.user;

    const prize = interaction.options.getString('prize', true).trim();
    const duration = interaction.options.getString('duration', true).trim();
    const userMessage = (interaction.options.getString('message') || '').trim();
    const requirement = (interaction.options.getString('requirement') || '').trim();

    if (!prize || !duration) {
      await interaction.editReply('Prize and Duration are required.');
      return;
    }

    const me = await guild.members.fetchMe();
    const ch = await guild.channels.fetch(GIVEAWAY_DONATIONS_CHANNEL_ID).catch(() => null);
    const isText = ch && (typeof ch.isTextBased === 'function' ? ch.isTextBased() : ch.isTextBased);

    if (!isText) {
      await interaction.editReply('Could not find the giveaway donations channel (or it is not text-based).');
      return;
    }

    const perms = ch.permissionsFor(me);
    if (!perms?.has(PermissionFlagsBits.ViewChannel)) {
      await interaction.editReply('I cannot view the giveaway donations channel.');
      return;
    }
    if (!perms?.has(PermissionFlagsBits.SendMessages)) {
      await interaction.editReply('I cannot send messages in the giveaway donations channel.');
      return;
    }

    const plain = `<@&${GIVEAWAY_MANAGER_ROLE_ID}>, <@${user.id}> wants to donate for a Giveaway`;

    const embed = new EmbedBuilder()
      .setTitle('🎁 Giveaway Donation')
      .setColor(0x1F8B4C)
      .addFields(
        { name: 'Prize', value: prize, inline: false },
        { name: 'Duration', value: duration, inline: false },
      )
      .setFooter({ text: `Requested by ${user.tag}` })
      .setTimestamp();

    if (userMessage) embed.addFields({ name: 'Message', value: userMessage });
    if (requirement) embed.addFields({ name: 'Requirement', value: requirement });

    await ch.send({ content: plain, allowedMentions: { roles: [GIVEAWAY_MANAGER_ROLE_ID], users: [user.id] } });
    await ch.send({ embeds: [embed] });

    await interaction.editReply(`Your giveaway donation has been posted in <#${GIVEAWAY_DONATIONS_CHANNEL_ID}>.`);

    try {
      await logCommand?.(interaction, {
        context: 'gdono',
        prize,
        duration,
        hasMessage: Boolean(userMessage),
        hasRequirement: Boolean(requirement),
      });
    } catch { }
  } catch (e) {
    console.error('handleGdono error:', e);
    await interaction.editReply('Something went wrong posting the giveaway donation.');
  }
}
