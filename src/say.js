// src/say.js
import { SlashCommandBuilder } from 'discord.js';
import { logCommand } from './logger.js';
import { forceVisible } from './command-utils.js';
import { LOG_CHANNEL_ID, SAY_ALLOWED_ROLES, ROLE_ADMIN } from './config.js';

export const saySlash = forceVisible(
  new SlashCommandBuilder()
    .setName('say')
    .setDescription('Make the bot say something (mentions disabled).')
    .addStringOption(opt =>
      opt.setName('text')
        .setDescription('The message you want the bot to say')
        .setRequired(true)
    )
);

const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

export async function handleSay(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'This command must be used in a server.', ephemeral: true });
  }

  // 🔐 Role gate: allowed roles OR Admin (or higher)
  const member = interaction.member;
  const adminRole = interaction.guild.roles.cache.get(ROLE_ADMIN);
  const isAdminOrHigher = adminRole
    ? member.roles.highest.position >= adminRole.position
    : false;

  if (!(hasAnyRole(member, SAY_ALLOWED_ROLES) || isAdminOrHigher)) {
    await interaction.reply({
      content: '❌ You don’t have permission to use **/say**.',
      ephemeral: true,
    });
    return;
  }

  const text = interaction.options.getString('text', true);

  await interaction.reply({ content: '✅ Sent!', ephemeral: true });

  await interaction.channel.send({
    content: text,
    allowedMentions: { parse: [] }
  });

  await logCommand(interaction, { text, channelId: interaction.channelId });
}
