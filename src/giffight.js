// src/giffight.js
import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} from 'discord.js';
import { logCommand } from './logger.js';
import { forceVisible } from './command-utils.js';
import { GIFFIGHT_ALLOWED_ROLES, ROLE_ADMIN } from './config.js';

export const giffightSlash = forceVisible(
  new SlashCommandBuilder()
    .setName('giffight')
    .setDescription('Start a 1m GIF battle on a theme; server votes the winner.')
    .addUserOption(opt =>
      opt.setName('target')
        .setDescription('Who you want to challenge')
        .setRequired(true))
    .addStringOption(opt =>
      opt.setName('theme')
        .setDescription('Theme/keyword for the GIFs (e.g., cats, rage, victory)')
        .setRequired(true)
    )
);

const activeChannels = new Set();

const isGifUrl = (url) => {
  if (!url) return false;
  const u = url.toLowerCase();
  return u.endsWith('.gif') || u.includes('tenor.com') || u.includes('giphy.com');
};

const extractGifUrl = (msg) => {
  for (const att of msg.attachments.values()) {
    const ct = (att.contentType || '').toLowerCase();
    if (ct.includes('image/gif') || att.name?.toLowerCase().endsWith('.gif')) {
      return att.url;
    }
  }
  const match = msg.content.match(/https?:\/\/\S+/gi);
  if (!match) return null;
  const firstGif = match.find(isGifUrl);
  return firstGif || null;
};

const hasAnyRole = (member, ids) => ids.some(id => member.roles.cache.has(id));

export async function handleGifFight(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Use this in a server channel.', ephemeral: true });
    return;
  }

  // 🔐 Role gate: allowed roles OR Admin (or higher)
  const member = interaction.member;
  const adminRole = interaction.guild.roles.cache.get(ROLE_ADMIN);
  const isAdminOrHigher =
    adminRole ? member.roles.highest.position >= adminRole.position : false;

  if (!(hasAnyRole(member, GIFFIGHT_ALLOWED_ROLES) || isAdminOrHigher)) {
    await interaction.reply({
      content: '❌ You don’t have permission to use **/giffight**.',
      ephemeral: true,
    });
    return;
  }

  const channel = interaction.channel;
  const challenger = interaction.user;
  const targetUser = interaction.options.getUser('target', true);
  const theme = interaction.options.getString('theme', true);

  if (targetUser.bot) {
    await interaction.reply({ content: 'You can’t challenge a bot.', ephemeral: true });
    return;
  }
  if (targetUser.id === challenger.id) {
    await interaction.reply({ content: 'Challenge someone else (not yourself).', ephemeral: true });
    return;
  }

  if (activeChannels.has(channel.id)) {
    await interaction.reply({ content: 'There’s already an active GIF fight in this channel. Try again later.', ephemeral: true });
    return;
  }
  activeChannels.add(channel.id);

  try {
    const intro = new EmbedBuilder()
      .setTitle('🎬 GIF FIGHT BEGINS!')
      .setColor(0x00B2FF)
      .setDescription(
        `**Theme:** \`${theme}\`\n\n` +
        `**Players:** <@${challenger.id}> vs <@${targetUser.id}>\n\n` +
        `You have **1 Minute** to post a **GIF** (link or GIF attachment) that matches the theme.\n` +
        `Only your **first valid GIF** counts. No edits.\n\n` +
        `After submissions, the server has **2 Minutes** to vote.`
      );

    await interaction.reply({ embeds: [intro] });

    const collectWindowMs = 60_000;

    const p1Promise = channel.awaitMessages({
      filter: m => m.author.id === challenger.id && !!extractGifUrl(m),
      max: 1,
      time: collectWindowMs
    });

    const p2Promise = channel.awaitMessages({
      filter: m => m.author.id === targetUser.id && !!extractGifUrl(m),
      max: 1,
      time: collectWindowMs
    });

    const [p1Res, p2Res] = await Promise.allSettled([p1Promise, p2Promise]);

    const p1Msg = p1Res.status === 'fulfilled' && p1Res.value.first() ? p1Res.value.first() : null;
    const p2Msg = p2Res.status === 'fulfilled' && p2Res.value.first() ? p2Res.value.first() : null;

    const p1Gif = p1Msg ? extractGifUrl(p1Msg) : null;
    const p2Gif = p2Msg ? extractGifUrl(p2Msg) : null;

    if (!p1Gif && !p2Gif) {
      await channel.send('⏱️ Time’s up! No valid GIFs were submitted. Fight canceled.');
      return;
    }

    const entriesEmbed = new EmbedBuilder()
      .setTitle('🗳️ Voting Time!')
      .setColor(0xFFD166)
      .setDescription(
        `Vote for the best GIF on **${theme}**!\n\n` +
        `${p1Gif ? `**A — <@${challenger.id}>**\n${p1Gif}\n` : 'A — *(no submission)*\n'}\n` +
        `${p2Gif ? `**B — <@${targetUser.id}>**\n${p2Gif}\n` : 'B — *(no submission)*\n'}`
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('vote:A').setLabel('Vote A').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('vote:B').setLabel('Vote B').setStyle(ButtonStyle.Primary)
    );

    const voteMsg = await channel.send({ embeds: [entriesEmbed], components: [row] });

    const voters = new Map();
    const collector = voteMsg.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 120_000
    });

    collector.on('collect', async (i) => {
      if (i.user.bot) return i.deferUpdate().catch(() => { });
      const choice = i.customId === 'vote:A' ? 'A' : 'B';
      if (choice === 'A' && !p1Gif) return i.reply({ content: 'Option A has no submission.', ephemeral: true });
      if (choice === 'B' && !p2Gif) return i.reply({ content: 'Option B has no submission.', ephemeral: true });

      voters.set(i.user.id, choice);
      await i.reply({ content: `Your vote for **${choice}** has been counted.`, ephemeral: true });
    });

    collector.on('end', async () => {
      let a = 0, b = 0;
      for (const v of voters.values()) {
        if (v === 'A') a++;
        else if (v === 'B') b++;
      }

      let resultText;
      if (a === 0 && b === 0) {
        resultText = 'No votes were cast. It’s a draw.';
      } else if (a === b) {
        resultText = `🤝 It’s a **draw**! A: **${a}** · B: **${b}**`;
      } else if (a > b) {
        resultText = `🏆 **Winner: <@${challenger.id}>** — A: **${a}** · B: **${b}**`;
      } else {
        resultText = `🏆 **Winner: <@${targetUser.id}>** — A: **${a}** · B: **${b}**`;
      }

      const resEmbed = new EmbedBuilder()
        .setTitle('🎉 GIF Fight Results')
        .setColor(0x06D6A0)
        .setDescription(
          `${resultText}\n\n` +
          `**Theme:** \`${theme}\`\n` +
          `A — <@${challenger.id}>\n` +
          `B — <@${targetUser.id}>`
        );

      await voteMsg.edit({ components: [] }).catch(() => { });
      await channel.send({ embeds: [resEmbed] }).catch(() => { });
    });

    try {
      await logCommand?.(interaction, {
        targetId: targetUser.id,
        theme,
        context: 'giffight'
      });
    } catch { }

  } catch (err) {
    console.error('giffight error:', err);
    if (!interaction.replied) {
      await interaction.reply({ content: '⚠️ Failed to start GIF fight.', ephemeral: true });
    }
  } finally {
    activeChannels.delete(interaction.channel.id);
  }
}
