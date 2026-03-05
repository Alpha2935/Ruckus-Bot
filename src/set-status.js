// src/set-status.js
import { ActivityType, SlashCommandBuilder } from 'discord.js';
import { HEAD_ADMIN_ROLE as HEAD_ADMIN_ROLE_ID } from './config.js';

export const setStatusCommand = new SlashCommandBuilder()
  .setName('set-status')
  .setDescription('Set bot presence (Head Admins only)')
  .setDefaultMemberPermissions(0)
  .setDMPermission(false);

export async function handleSetStatus(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: '❌ This command can only be used in a server.', ephemeral: true });
  }

  const guild = interaction.guild;
  const headAdminRole = guild.roles.cache.get(HEAD_ADMIN_ROLE_ID);

  if (!headAdminRole) {
    return interaction.reply({ content: '⚠️ Head Admin role not found in this server.', ephemeral: true });
  }

  const highestRole = interaction.member.roles.highest;
  if (highestRole.position < headAdminRole.position) {
    return interaction.reply({ content: '❌ You must be a Head Admin or higher to use this command.', ephemeral: true });
  }

  // Options
  const typeStr = interaction.options.getString('type', true).toLowerCase();
  const name = interaction.options.getString('text', true); // no auto prefix
  const status = interaction.options.getString('status') ?? 'online';
  const url = interaction.options.getString('url') ?? undefined;

  const map = {
    playing: ActivityType.Playing,
    listening: ActivityType.Listening,
    watching: ActivityType.Watching,
    competing: ActivityType.Competing,
    streaming: ActivityType.Streaming,
  };
  const type = map[typeStr];
  if (!type) {
    return interaction.reply({ content: '❌ Invalid type.', ephemeral: true });
  }
  if (type === ActivityType.Streaming && !url) {
    return interaction.reply({ content: '❌ Streaming requires a valid URL.', ephemeral: true });
  }

  await interaction.client.user.setPresence({
    activities: [{ name, type, ...(type === ActivityType.Streaming ? { url } : {}) }],
    status,
  });

  return interaction.reply({
    content: `✅ Presence set to **${typeStr}** with “${name}” (${status}).`,
    ephemeral: true,
  });
}
