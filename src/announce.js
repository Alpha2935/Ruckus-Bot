import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  PermissionsBitField,
  EmbedBuilder,
} from 'discord.js';

// /announce
// Admin+ only. Lets admins make the bot send any message (including @everyone and external emojis 😈)
// to any text channel, with auto-chunking for long messages.
//
// Fields:
//   channel: Which channel to send to
//   message: Full announcement text
//
// Safety features:
// - Only members with Admin role OR Administrator permission can use
// - Validates channel + bot perms
// - Checks bot has SendMessages AND UseExternalEmojis so we can use emojis from other servers
// - Sends raw content (preserves @everyone, @here, and custom emojis)
// - Uses deferReply() + editReply() so interaction never times out
//
import { ROLE_ADMIN } from './config.js';

export const announceSlash = new SlashCommandBuilder()
  .setName('announce')
  .setDescription('📢 Send a server announcement to a channel (Admin only).')
  .addChannelOption(opt =>
    opt
      .setName('channel')
      .setDescription('Which channel should I announce in?')
      .setRequired(true)
  )
  .addStringOption(opt =>
    opt
      .setName('message')
      .setDescription('The announcement text to send (supports @everyone and external emojis).')
      .setRequired(true)
      .setMinLength(1)
  );

export async function handleAnnounce(interaction) {
  // Must only respond in guilds
  if (!interaction.inGuild()) {
    return interaction.reply({
      content: 'This command can only be used in a server.',
      ephemeral: true,
    });
  }

  const guild = interaction.guild;
  const invoker = interaction.member;

  // ----- PERMISSION CHECK -----
  //
  // User can run this command if:
  // - They have the Admin role, OR
  // - They have Administrator permission in the guild.
  //
  const isAdminRole = invoker.roles.cache.has(ROLE_ADMIN);
  const hasAdminPerm = invoker.permissions.has(PermissionsBitField.Flags.Administrator);

  if (!isAdminRole && !hasAdminPerm) {
    return interaction.reply({
      content: '🚫 You don’t have permission to use /announce.',
      ephemeral: true,
    });
  }

  // Defer so we don't hit the 3s timeout while we validate and send
  await interaction.deferReply({ ephemeral: true });

  // ----- FETCH INPUTS -----
  const targetChannel = interaction.options.getChannel('channel', true);
  const announcementRaw = interaction.options.getString('message', true);

  // ----- CHANNEL VALIDATION -----
  // Must be:
  // - in this guild
  // - text-based so .send() works
  if (targetChannel.guildId !== guild.id) {
    return interaction.editReply({
      content: '❌ That channel is not in this server.',
    });
  }
  if (!targetChannel.isTextBased?.()) {
    return interaction.editReply({
      content: '❌ I can only announce in text-based channels.',
    });
  }

  // ----- BOT PERMISSION CHECK -----
  // We must be able to:
  // - Send messages
  // - Use external emojis (so custom emojis from other servers render)
  //
  const me = await guild.members.fetchMe();
  const botPerms = targetChannel.permissionsFor(me);

  if (
    !botPerms?.has(PermissionsBitField.Flags.SendMessages)
  ) {
    return interaction.editReply({
      content: `❌ I don’t have permission to send messages in <#${targetChannel.id}>.`,
    });
  }

  if (
    !botPerms?.has(PermissionsBitField.Flags.UseExternalEmojis)
  ) {
    return interaction.editReply({
      content: `❌ I can't use external emojis in <#${targetChannel.id}>. Please give me "Use External Emojis" in that channel and try again.`,
    });
  }

  // Note: We are NOT blocking if we lack MentionEveryone.
  // By default, bots can mention @everyone/@here if the role allows it in that channel.
  // If the server wants to restrict it, they'll handle perms.
  // If the bot doesn't have MentionEveryone and tries it, Discord will just drop the ping.

  // ----- MESSAGE CHUNKING -----
  //
  // Discord has a 2000-character hard cap per message.
  // We'll split into 2000-char chunks and send them sequentially
  // so admins can paste Massive Announcements™.
  //
  const CHUNK_SIZE = 2000;
  const chunks = [];
  for (let i = 0; i < announcementRaw.length; i += CHUNK_SIZE) {
    chunks.push(announcementRaw.slice(i, i + CHUNK_SIZE));
  }

  // ----- SEND ANNOUNCEMENT -----
  //
  // We send each chunk as raw content (not an embed):
  // - @everyone and @here work
  // - custom emojis like <:coolthing:123> or <a:dance:456> work,
  //   including ones from other servers because we checked UseExternalEmojis
  //
  try {
    for (const [idx, part] of chunks.entries()) {
      const contentToSend =
        idx === 0
          ? part
          : `...(continued)...\n${part}`;

      await targetChannel.send({ content: contentToSend });
    }
  } catch (err) {
    console.error('announce send error:', err);
    return interaction.editReply({
      content: `❌ Failed to announce in <#${targetChannel.id}>. Check my permissions and try again.`,
    });
  }

  // ----- EPHEMERAL CONFIRMATION -----
  //
  // Show a neat summary to the invoker only.
  //
  const confirmEmbed = new EmbedBuilder()
    .setTitle('📢 Announcement Sent')
    .setDescription(
      [
        `Channel: <#${targetChannel.id}>`,
        `Length: ${announcementRaw.length} characters`,
        chunks.length > 1
          ? `Sent in ${chunks.length} separate messages.`
          : 'Sent in 1 message.',
        `External Emojis: ✅`,
      ].join('\n'),
    )
    .setColor(0x00aeff)
    .setFooter({ text: `Requested by ${interaction.user.tag}` })
    .setTimestamp();

  return interaction.editReply({
    embeds: [confirmEmbed],
  });
}
