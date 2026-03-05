// src/mentionrole.js
import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';
import { logCommand } from './logger.js';
import {
  MENTIONROLE_STAFF_ROLE as ROLE_STAFF,
  MENTIONROLE_PING_CHOICES as PING_CHOICES,
} from './config.js';

export const mentionRoleSlash = new SlashCommandBuilder()
  .setName('mentionrole')
  .setDescription('Create a custom event announcement with role ping.')
  .addStringOption(opt =>
    opt.setName('ping')
      .setDescription('Select which role(s) to ping')
      .setRequired(true)
      .addChoices(...PING_CHOICES)
  )
  .addStringOption(opt =>
    opt.setName('event')
      .setDescription('Event name')
      .setRequired(true)
  )
  .addStringOption(opt =>
    opt.setName('prize')
      .setDescription('Prize amount')
      .setRequired(true)
  )
  .addUserOption(opt =>
    opt.setName('donor')
      .setDescription('(Optional) Donor user mention')
      .setRequired(false)
  )
  .addStringOption(opt =>
    opt.setName('requirement')
      .setDescription('(Optional) Requirement message')
      .setRequired(false)
  );

export async function handleMentionRole(interaction) {
  try {
    if (!interaction.inGuild()) {
      return interaction.reply({ content: 'Use this in a server.', ephemeral: true });
    }

    // ACKNOWLEDGE IMMEDIATELY (prevents “application did not respond”)
    // Make the ack ephemeral; the public announcement is sent via channel.send below.
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true });
    }

    const invoker = interaction.member;
    if (!invoker.roles.cache.has(ROLE_STAFF)) {
      return interaction.editReply({ content: 'You need the **Staff** role to use /mentionrole.' });
    }

    const pingValue = interaction.options.getString('ping', true);
    const eventName = interaction.options.getString('event', true);
    const prize = interaction.options.getString('prize', true);
    const donorUser = interaction.options.getUser('donor', false);
    const requirement = interaction.options.getString('requirement', false);

    const roleIds = pingValue.split(',').map(s => s.trim()).filter(Boolean);
    const roleMentions = roleIds.map(id => `<@&${id}>`).join(' ');
    const headline = `**${roleMentions} for ${prize}**`;

    const embed = new EmbedBuilder()
      .setColor(0x00FFFB)
      .setTitle('📣 Event Announcement')
      .addFields(
        { name: 'Event', value: eventName, inline: true },
        { name: 'Prize', value: prize, inline: true }
      );

    if (donorUser) embed.addFields({ name: 'Donor', value: `<@${donorUser.id}>`, inline: true });
    if (requirement) embed.addFields({ name: 'Requirement', value: requirement });

    // Post the public announcement directly to the channel (no allowedMentions object).
    await interaction.channel.send({
      content: headline,
      embeds: [embed],
      // intentionally no allowedMentions here per request
    });

    // Ephemeral confirmation to the command invoker
    await interaction.editReply({ content: '✅ Announcement posted.' });

    await logCommand(interaction, {
      pingRoleIds: roleIds,
      eventName,
      prize,
      donorId: donorUser?.id ?? null,
      requirement: requirement ?? null,
    });
  } catch (err) {
    console.error('Error in /mentionrole:', err);
    // Try to surface an error to the user without throwing:
    if (interaction.deferred && !interaction.replied) {
      await interaction.editReply({ content: '⚠️ Something went wrong while running this command.' }).catch(() => { });
    } else if (!interaction.deferred && !interaction.replied) {
      await interaction.reply({ content: '⚠️ Something went wrong while running this command.', ephemeral: true }).catch(() => { });
    }
  }
}
