// src/gifevent.js
import {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
} from 'discord.js';
import { logCommand } from './logger.js';
import { ROLE_STAFF } from './config.js';

export const gifeventSlash = new SlashCommandBuilder()
  .setName('gifevent')
  .setDescription('🎬 Host a GIF battle event!')
  .addUserOption(opt =>
    opt.setName('target-1')
      .setDescription('First participant')
      .setRequired(true)
  )
  .addUserOption(opt =>
    opt.setName('target-2')
      .setDescription('Second participant')
      .setRequired(true)
  )
  .addStringOption(opt =>
    opt.setName('theme')
      .setDescription('Theme for the GIF battle (e.g., anime, rage, victory)')
      .setRequired(true)
  )
  .addIntegerOption(opt =>
    opt.setName('vote-time')
      .setDescription('Voting duration in seconds (e.g., 120 for 2 minutes)')
      .setRequired(true)
  )
  .setDefaultMemberPermissions(0)
  .setDMPermission(false);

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
  return match.find(isGifUrl) || null;
};

function chunkMentions(mentions, perField = 20) {
  const chunks = [];
  for (let i = 0; i < mentions.length; i += perField) {
    chunks.push(mentions.slice(i, i + perField));
  }
  return chunks;
}

export async function handleGifEvent(interaction) {
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'This can only be used in a server.', ephemeral: true });
  }

  const invoker = interaction.member;
  if (!invoker.roles.cache.has(ROLE_STAFF)) {
    return interaction.reply({ content: '🚫 Only **Staff or higher** can use this command.', ephemeral: true });
  }

  const channel = interaction.channel;
  const challenger = interaction.options.getUser('target-1', true);
  const targetUser = interaction.options.getUser('target-2', true);
  const theme = interaction.options.getString('theme', true);
  const voteTime = interaction.options.getInteger('vote-time', true) * 1000;

  if (challenger.bot || targetUser.bot) {
    return interaction.reply({ content: '🤖 Bots cannot participate.', ephemeral: true });
  }
  if (challenger.id === targetUser.id) {
    return interaction.reply({ content: 'Pick **two different users**.', ephemeral: true });
  }

  const intro = new EmbedBuilder()
    .setTitle('🎉 GIF EVENT BEGINS! 🎉')
    .setColor(0xFF66CC)
    .setDescription(
      `**Theme:** \`${theme}\`\n\n` +
      `👤 **Players:** <@${challenger.id}> 🆚 <@${targetUser.id}>\n\n` +
      `Both players must send **1 GIF** matching the theme. Only the **first valid GIF** counts!\n\n` +
      `Then the server votes! 🗳️`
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
    return channel.send('⏱️ No valid GIFs submitted. Event canceled.');
  }

  const entriesEmbed = new EmbedBuilder()
    .setTitle('🗳️ Voting Time!')
    .setColor(0xFFD700)
    .setDescription(
      `Vote for the best GIF on **${theme}**!\n\n` +
      `${p1Gif ? `🅰️ — <@${challenger.id}>\n${p1Gif}\n` : '🅰️ — *(no submission)*\n'}\n` +
      `${p2Gif ? `🅱️ — <@${targetUser.id}>\n${p2Gif}\n` : '🅱️ — *(no submission)*\n'}`
    );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('vote:A').setLabel('🅰️ Vote A').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('vote:B').setLabel('🅱️ Vote B').setStyle(ButtonStyle.Primary)
  );

  const voteMsg = await channel.send({ embeds: [entriesEmbed], components: [row] });

  const voters = new Map();
  const collector = voteMsg.createMessageComponentCollector({
    componentType: ComponentType.Button,
    time: voteTime
  });

  collector.on('collect', async (i) => {
    if (i.user.bot) return i.deferUpdate().catch(() => { });
    const choice = i.customId === 'vote:A' ? 'A' : 'B';
    if (choice === 'A' && !p1Gif) return i.reply({ content: '❌ Option A has no submission.', ephemeral: true });
    if (choice === 'B' && !p2Gif) return i.reply({ content: '❌ Option B has no submission.', ephemeral: true });

    voters.set(i.user.id, choice);
    await i.reply({ content: `✅ Your vote for **${choice}** has been counted!`, ephemeral: true });
  });

  collector.on('end', async () => {
    let a = 0, b = 0;
    const votersListA = [];
    const votersListB = [];

    for (const [userId, v] of voters.entries()) {
      if (v === 'A') {
        a++;
        votersListA.push(`<@${userId}>`);
      } else {
        b++;
        votersListB.push(`<@${userId}>`);
      }
    }

    const total = a + b;
    const aPct = total ? Math.round((a / total) * 100) : 0;
    const bPct = total ? Math.round((b / total) * 100) : 0;

    let winnerUser = null;
    let winnerTag = 'Draw';
    if (a > b) { winnerUser = challenger; winnerTag = `<@${challenger.id}>`; }
    if (b > a) { winnerUser = targetUser; winnerTag = `<@${targetUser.id}>`; }

    const summary = new EmbedBuilder()
      .setTitle('🎊 GIF Event — Results')
      .setColor(winnerUser ? 0x06D6A0 : 0x5865F2)
      .setDescription(
        `${winnerUser ? `🏆 **Winner:** ${winnerTag}` : '🤝 **Draw!**'} ` +
        `— A: **${a}** (${aPct}%) · B: **${b}** (${bPct}%)`
      )
      .addFields(
        { name: '🎭 Theme', value: `\`${theme}\``, inline: true },
        { name: '🕒 Voting Duration', value: `${Math.round(voteTime / 1000)}s`, inline: true },
        { name: '👥 Turnout', value: `${total} voter${total === 1 ? '' : 's'}`, inline: true },
      )
      .setTimestamp();

    await voteMsg.edit({ components: [] }).catch(() => { });
    await channel.send({ embeds: [summary] }).catch(() => { });

    const aCard = new EmbedBuilder()
      .setTitle('🅰️ Entry — Challenger')
      .setColor(0x00B2FF)
      .setDescription(`<@${challenger.id}> — **${a}** vote${a === 1 ? '' : 's'} (${aPct}%)`);

    const aChunks = chunkMentions(votersListA, 20);
    if (aChunks.length) {
      aChunks.forEach((chunk, idx) => {
        aCard.addFields({ name: idx === 0 ? '🗳️ Voters' : '🗳️ Voters (cont.)', value: chunk.join(' · ') });
      });
    } else {
      aCard.addFields({ name: '🗳️ Voters', value: '*No voters*' });
    }

    const bCard = new EmbedBuilder()
      .setTitle('🅱️ Entry — Contender')
      .setColor(0xFF4D6D)
      .setDescription(`<@${targetUser.id}> — **${b}** vote${b === 1 ? '' : 's'} (${bPct}%)`);

    const bChunks = chunkMentions(votersListB, 20);
    if (bChunks.length) {
      bChunks.forEach((chunk, idx) => {
        bCard.addFields({ name: idx === 0 ? '🗳️ Voters' : '🗳️ Voters (cont.)', value: chunk.join(' · ') });
      });
    } else {
      bCard.addFields({ name: '🗳️ Voters', value: '*No voters*' });
    }

    await channel.send({ embeds: [aCard] }).catch(() => { });
    await channel.send({ embeds: [bCard] }).catch(() => { });
  });

  try {
    await logCommand?.(interaction, {
      context: 'gifevent',
      targets: [challenger.id, targetUser.id],
      theme,
      voteTime,
    });
  } catch { }
}
