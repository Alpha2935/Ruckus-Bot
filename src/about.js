// src/about.js
import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';

const BRAND_COLOR = 0xFF4500; // Ruckus orange-red

export const aboutCommand = new SlashCommandBuilder()
  .setName('about')
  .setDescription('Learn about Ruckus and what it can do.');

export async function handleAbout(interaction) {
  const bot = interaction.client.user;
  const guilds = interaction.client.guilds.cache.size;

  const description = `
💥 **Ruckus** — the chaotic-fun Discord bot your server didn't know it needed.

Bring energy, fun, and a touch of chaos to your community! ✨ Ruckus is designed to keep conversations exciting, friendships playful, and servers active.

With a mix of quirky pranks, role shuffles, social utilities, and friendly competitions, it's the perfect blend of entertainment and utility. ⚔️💬  

🎲 **Fun commands** — hack, expose, bully, embarrass, GIF fights
🛡️ **Moderation tools** — mute, hell-ban, snipe, logging
💎 **Donation tracking** — pending, event, mafia, giveaway pings
🤝 **Partnership system** — automated partner channels & opt-out
📢 **Engagement** — compliment chains, topic posting, onboarding
  `;

  const embed = new EmbedBuilder()
    .setColor(BRAND_COLOR)
    .setAuthor({ name: 'Ruckus', iconURL: bot.displayAvatarURL() })
    .setTitle('About Ruckus 💥')
    .setDescription(description)
    .setThumbnail(bot.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Servers', value: `${guilds}`, inline: true },
      { name: 'Version', value: `v1.0.0`, inline: true },
      { name: 'Library', value: 'discord.js v14', inline: true },
    )
    .setFooter({ text: 'Ruckus • Open Source on GitHub' });

  await interaction.reply({ embeds: [embed] });
}
