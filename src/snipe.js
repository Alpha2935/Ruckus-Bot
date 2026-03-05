import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

// Cache deleted messages per channel
// Structure: Map<channelId, Array<{ userId, content, attachments, timestamp }>>
const snipeCache = new Map();

export const snipeSlash = new SlashCommandBuilder()
  .setName('snipe')
  .setDescription('Reveal the last deleted message in this channel.')
  .addUserOption(opt =>
    opt.setName('user')
      .setDescription('Show last deleted message by this user (optional)')
      .setRequired(false)
  );

/**
 * Handle the /snipe command
 */
export async function handleSnipe(interaction) {
  const channelId = interaction.channel.id;
  const user = interaction.options.getUser('user');

  const messages = snipeCache.get(channelId);
  if (!messages || messages.length === 0) {
    return interaction.reply({ content: '❌ Nothing to snipe in this channel.', ephemeral: true });
  }

  let target;
  if (user) {
    target = messages.find(m => m.userId === user.id);
    if (!target) {
      return interaction.reply({ content: `❌ No deleted messages found for ${user}.`, ephemeral: true });
    }
  } else {
    target = messages[0]; // most recent deleted
  }

  const embed = new EmbedBuilder()
    .setColor(0xFF4444)
    .setAuthor({ name: `Message by ${target.username}`, iconURL: target.avatar })
    .setDescription(target.content || '*[no text]*')
    .setFooter({ text: `Deleted at` })
    .setTimestamp(target.timestamp);

  // If there’s an image/gif, show it inline
  if (target.attachments.length > 0) {
    embed.setImage(target.attachments[0]);
  }

  await interaction.reply({ embeds: [embed] });
}

/**
 * Track deleted messages — call this in your main index.js
 */
export function onMessageDelete(message) {
  if (!message.guild || message.author?.bot) return;

  const channelId = message.channel.id;
  const entry = {
    userId: message.author.id,
    username: message.author.tag,
    avatar: message.author.displayAvatarURL(),
    content: message.content,
    attachments: message.attachments.map(att => att.url),
    timestamp: new Date(),
  };

  // Add to cache
  const messages = snipeCache.get(channelId) || [];
  messages.unshift(entry); // put newest at front
  snipeCache.set(channelId, messages.slice(0, 10)); // keep last 10 snipes max
}
