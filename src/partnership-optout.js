// src/partnership-optout.js
// Partnership Opt-Out System
// ESM module for discord.js v14

import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';

/* =========================
 * CONSTANTS / CONFIG
 * ========================= */

import {
  PARTNERSHIP_CHANNEL_ID,
  ROLE_NO_PARTNERSHIP,
  ROLE_PARTNERSHIP_MEMBER,
  ROLE_ADMIN,
} from './config.js';

// Custom ID for the interaction button
const BUTTON_ID = 'partnership:no_ping_toggle';

/* =========================
 * HELPERS
 * ========================= */

// someone is allowed to run /partnership if they either:
// - have ManageGuild permission OR
// - have the Admin role explicitly
function isStaff(interaction) {
  const member = interaction.member;
  if (!member) return false;

  // check ManageGuild
  if (member.permissions?.has(PermissionFlagsBits.ManageGuild)) return true;

  // check explicit admin role
  if (member.roles?.cache?.has(ROLE_ADMIN)) return true;

  return false;
}

/**
 * Build the embed shown in the partnership channel.
 */
function buildPartnershipEmbed() {
  return new EmbedBuilder()
    .setColor(0x9b59b6)
    .setTitle('📢 Partnership Pings / Opt-Out')
    .setDescription([
      `By opting out:`,
      `• You will get the **NO Partnership** role.`,
      `• You will be **removed** from the **Partnership Members** role.`,
      `• You will NOT receive future partnership ping messages.`,
      ``,
      `If you ever change your mind later, Staff can re-add you to partnership pings.`,
    ].join('\n'))
    .setFooter({ text: 'Click the button below to opt out of partnership pings.' });
}

/**
 * Build the row with the opt-out button.
 */
function buildPartnershipRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(BUTTON_ID)
      .setLabel('Opt Out of Partnership Pings')
      .setStyle(ButtonStyle.Danger)
  );
}

/* =========================
 * SLASH COMMAND
 * ========================= */

export const partnershipCommand =
  new SlashCommandBuilder()
    .setName('partnership')
    .setDescription('Partnership ping opt-out management (Admin only).')
    .addSubcommand(sc =>
      sc.setName('setup')
        .setDescription('Post the No Partnership opt-out message in the partnership roles channel.')
    )
    // default perms: ManageGuild. This hides it from most users in Discord UI.
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);

/**
 * Handle /partnership slash commands.
 */
export async function handlePartnershipSlash(interaction) {
  try {
    if (!interaction.isChatInputCommand() || interaction.commandName !== 'partnership') return;

    // Check if user is allowed
    if (!isStaff(interaction)) {
      return interaction.reply({
        content: 'Only Admin / Staff can run this.',
        ephemeral: true,
      });
    }

    // Defer ASAP so Discord stops the 3s timer immediately
    await interaction.deferReply({ ephemeral: true });

    const sub = interaction.options.getSubcommand();

    if (sub === 'setup') {
      // Fetch the target channel (partnership/roles channel)
      const channel =
        interaction.client.channels.cache.get(PARTNERSHIP_CHANNEL_ID) ||
        await interaction.client.channels.fetch(PARTNERSHIP_CHANNEL_ID).catch(() => null);

      if (!channel) {
        return interaction.editReply({
          content: `Cannot find the partnership role channel (<#${PARTNERSHIP_CHANNEL_ID}>). Check my permissions / channel ID.`,
        });
      }

      // Build embed + row
      const embed = buildPartnershipEmbed();
      const row = buildPartnershipRow();

      try {
        await channel.send({
          embeds: [embed],
          components: [row],
        });

        return interaction.editReply({
          content: `✅ Posted the opt-out panel in <#${PARTNERSHIP_CHANNEL_ID}>.`,
        });
      } catch (err) {
        console.error('[partnership] Failed to send setup message:', err);
        return interaction.editReply({
          content: `❌ I couldn't send the opt-out panel. Check if I can Send Messages / Embed Links / Use External Emojis in <#${PARTNERSHIP_CHANNEL_ID}>.`,
        });
      }
    }

    // if somehow subcommand is unknown
    return interaction.editReply({
      content: 'Unhandled subcommand.',
    });

  } catch (err) {
    console.error('handlePartnershipSlash error:', err);

    // If we already deferred, interaction.deferred === true so we must editReply/followUp.
    if (interaction.deferred || interaction.replied) {
      try {
        await interaction.editReply({
          content: '❌ Something went wrong running this command.',
        });
      } catch {
        /* ignore */
      }
    } else {
      try {
        await interaction.reply({
          content: '❌ Something went wrong running this command.',
          ephemeral: true,
        });
      } catch {
        /* ignore */
      }
    }
  }
}

/* =========================
 * COMPONENT HANDLER
 * ========================= */

/**
 * Handle button interactions from the partnership opt-out panel.
 */
export async function handlePartnershipComponent(interaction) {
  if (!interaction.isButton?.() || !interaction.isButton()) return;
  if (interaction.customId !== BUTTON_ID) return;

  // Ignore bots and weird contexts
  if (!interaction.guild || !interaction.member || interaction.user?.bot) {
    return interaction.reply({
      content: 'This action is not available.',
      ephemeral: true,
    });
  }

  // Enforce channel check so people can’t steal the button elsewhere
  if (interaction.channelId !== PARTNERSHIP_CHANNEL_ID) {
    return interaction.reply({
      content: 'You can only use this button in the official partnership role channel.',
      ephemeral: true,
    });
  }

  // Make sure the bot can manage roles
  const meAsGuildMember = interaction.guild.members.me;
  if (
    !meAsGuildMember ||
    !meAsGuildMember.permissions.has(PermissionFlagsBits.ManageRoles)
  ) {
    return interaction.reply({
      content: 'I do not have Manage Roles permission. Please tell Admin.',
      ephemeral: true,
    });
  }

  const member = interaction.member; // GuildMember of the clicker

  try {
    // Give NO Partnership role
    if (!member.roles.cache.has(ROLE_NO_PARTNERSHIP)) {
      await member.roles.add(
        ROLE_NO_PARTNERSHIP,
        'User opted out of partnership pings'
      );
    }

    // Remove Partnership Members role
    if (member.roles.cache.has(ROLE_PARTNERSHIP_MEMBER)) {
      await member.roles.remove(
        ROLE_PARTNERSHIP_MEMBER,
        'User opted out of partnership pings'
      );
    }

    return interaction.reply({
      content: [
        `You have opted out of partnership pings.`,
        ``,
        `✅ Added <@&${ROLE_NO_PARTNERSHIP}>`,
        `❌ Removed <@&${ROLE_PARTNERSHIP_MEMBER}>`,
        ``,
        `You will no longer receive partnership announcements.`,
      ].join('\n'),
      ephemeral: true,
    });

  } catch (err) {
    console.error('[partnership] role update failed:', err);

    return interaction.reply({
      content: `I couldn't update your roles. This usually means my bot role is too low in the role list (I must be above those roles). Please contact Admin.`,
      ephemeral: true,
    });
  }
}

/* =========================
 * EXPORTS
 * ========================= */
export const data = partnershipCommand;
export const execute = handlePartnershipSlash;
