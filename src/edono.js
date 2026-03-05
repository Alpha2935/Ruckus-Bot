// src/edono.js — Dank Memer: Event donation ping
import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { safeAck } from './interaction-utils.js';
import { EVENT_MANAGER_ROLE_ID, EVENT_DONATIONS_CHANNEL_ID } from './config.js';

export const edonoSlash = new SlashCommandBuilder()
  .setName('edono')
  .setDescription('Create an event donation request that pings Event Managers in the donations channel.')
  .addStringOption(o => o.setName('prize').setDescription('Prize (e.g., 100m, 1b, 1x Item Name)').setRequired(true))
  .addStringOption(o => o.setName('event').setDescription('Event name').setRequired(true))
  .addStringOption(o => o.setName('message').setDescription('Optional note').setRequired(false))
  .addStringOption(o => o.setName('requirement').setDescription('Optional requirement').setRequired(false))
  .setDefaultMemberPermissions(null)
  .setDMPermission(false);

export async function handleEdono(interaction) {
  const ack = await safeAck(interaction, 'Posting your event donation...');
  if (!ack.ok) return;

  try {
    const guild = interaction.guild;
    const user = interaction.user;

    const prize = interaction.options.getString('prize', true).trim();
    const eventName = interaction.options.getString('event', true).trim();
    const userMessage = (interaction.options.getString('message') || '').trim();
    const requirement = (interaction.options.getString('requirement') || '').trim();

    if (!prize || !eventName) {
      await interaction.editReply('Prize and Event are required.');
      return;
    }

    const me = await guild.members.fetchMe();
    const ch = await guild.channels.fetch(EVENT_DONATIONS_CHANNEL_ID).catch(() => null);
    const isText = ch && (typeof ch.isTextBased === 'function' ? ch.isTextBased() : ch.isTextBased);

    if (!isText) {
      await interaction.editReply('I could not find the donations channel or it is not text-based.');
      return;
    }

    const perms = ch.permissionsFor(me);
    if (!perms?.has(PermissionFlagsBits.ViewChannel)) {
      await interaction.editReply('I cannot view the donations channel.');
      return;
    }
    if (!perms?.has(PermissionFlagsBits.SendMessages)) {
      await interaction.editReply('I cannot send messages in the donations channel.');
      return;
    }

    const plain = `<@&${EVENT_MANAGER_ROLE_ID}>, <@${user.id}> wants to donate for ${eventName}`;

    const embed = new EmbedBuilder()
      .setTitle('🎁 Event Donation')
      .setColor(0x00A67E)
      .addFields(
        { name: 'Event', value: eventName, inline: false },
        { name: 'Prize', value: prize, inline: false },
      )
      .setFooter({ text: `Requested by ${user.tag}` })
      .setTimestamp();

    if (userMessage) embed.addFields({ name: 'Message', value: userMessage });
    if (requirement) embed.addFields({ name: 'Requirement', value: requirement });

    await ch.send({ content: plain, allowedMentions: { roles: [EVENT_MANAGER_ROLE_ID], users: [user.id] } });
    await ch.send({ embeds: [embed] });

    await interaction.editReply(`Your donation for **${eventName}** has been posted in <#${EVENT_DONATIONS_CHANNEL_ID}>.`);
  } catch (e) {
    console.error('handleEdono error:', e);
    await interaction.editReply('Something went wrong posting the donation request.');
  }
}
