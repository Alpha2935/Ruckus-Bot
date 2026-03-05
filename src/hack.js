import { SlashCommandBuilder, EmbedBuilder, PermissionsBitField } from 'discord.js';
import { logCommand } from './logger.js';
import { HELL_ROLE_ID, HELL_CHANNEL_ID, HACK_LOADING_EMOJI } from './config.js';

// Slash definition
export const hackSlash = new SlashCommandBuilder()
  .setName('hack')
  .setDescription('💻 Dramatically "hack" a user (prank). Harmless & fictional.')
  .addUserOption(opt =>
    opt.setName('target')
      .setDescription('Who you want to "hack" (prank)')
      .setRequired(true)
  );

// Small per-user cooldown to avoid spam
const COOLDOWN_MS = 20_000;
const cooldowns = new Map();

// Animated loading emoji
const loadingEmoji = HACK_LOADING_EMOJI || '<a:loading:0>';

// helpers
const sleep = (ms) => new Promise(res => setTimeout(res, ms));

function buildStageEmbed(title, detail, percent, color = 0x2F3136) {
  return new EmbedBuilder()
    .setTitle(title)
    .setDescription(`${loadingEmoji}  **${percent}%** — ${detail}`)
    .setColor(color)
    .setFooter({ text: `Progress: ${percent}%` })
    .setTimestamp();
}

// Stages (stop at 91% then either fail or success)
const EMBARRASSING_DISCORD_STAGES = [
  ['Detecting risky profile pics', 'Spotting avatars that barely skirt the ToS…', 6, 0xD776A9],
  ['Ranking thirst trap attempts', 'How many sultry selfies did <user> drop?', 18, 0xF4B134],
  ['Scouring flirty message chains', 'Compiling spicy flirts and “Are you single?” DMs…', 30, 0xCA55F7],
  ['Listing suggestive emoji replies', 'Counting those 🍆 and 🍑 moments in chat.', 41, 0xFE7BB8],
  ['Highlighting dirty joke fails', 'Those “adult” jokes that got no laughs…', 53, 0xA2345F],
  ['Flagging steamy nickname changes', 'Cataloging nicknames too hot for PG.', 65, 0x9F44DD],
  ['Ranking cringe simping logs', 'How many times <user> tried—and failed—to impress.', 74, 0xF9CD41],
  ['Compiling ambiguous GIF shares', 'Measuring every “too spicy for Disney” GIF.', 82, 0xC2B0A6],
  ['Spotting borderline fanfic posts', 'All those stories that tread the line.', 91, 0xDD8297],
];

function captureOverwriteData(ow) {
  if (!ow) return null;
  return {
    allow: ow.allow?.bitfield?.toString?.() ?? ow.allow?.toString?.() ?? '0',
    deny: ow.deny?.bitfield?.toString?.() ?? ow.deny?.toString?.() ?? '0',
    type: ow.type,
  };
}

async function restoreOverwrite(channel, userId, saved) {
  try {
    if (!saved) {
      await channel.permissionOverwrites.delete(userId).catch(() => { });
      return;
    }
    const allow = BigInt(saved.allow || '0');
    const deny = BigInt(saved.deny || '0');
    await channel.permissionOverwrites.edit(userId, { allow, deny }).catch(() => { });
  } catch (e) {
    console.error(`restoreOverwrite error on #${channel.id}:`, e);
  }
}

export async function handleHack(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'This command can only be used in a server.', ephemeral: true });
    return;
  }

  const invoker = interaction.user;
  const target = interaction.options.getUser('target', true);

  if (target.bot) {
    await interaction.reply({ content: 'You cannot "hack" a bot (prank only).', ephemeral: true });
    return;
  }
  if (target.id === invoker.id) {
    await interaction.reply({ content: "Self-hack? That's suspicious. Try someone else.", ephemeral: true });
    return;
  }

  // Cooldown
  const last = cooldowns.get(invoker.id) ?? 0;
  const now = Date.now();
  if (now - last < COOLDOWN_MS) {
    const remaining = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
    await interaction.reply({ content: `⏳ Cooldown active. Try again in **${remaining}s**.`, ephemeral: true });
    return;
  }
  cooldowns.set(invoker.id, now);

  // Defer reply to avoid timeouts while we run stages
  await interaction.deferReply();

  try {
    // Stage 1 -> show and pause a bit longer so it's readable
    const [t1, d1, p1, c1] = EMBARRASSING_DISCORD_STAGES[0];
    const initialEmbed = buildStageEmbed(t1, d1.replace(/<user>/g, `<@${target.id}>`), p1, c1);
    const message = await interaction.followUp({ embeds: [initialEmbed], fetchReply: true });

    await sleep(3000); // give Stage 1 a clear reading window

    // Remaining stages with steady pacing
    for (let i = 1; i < EMBARRASSING_DISCORD_STAGES.length; i++) {
      const [title, detail, pct, color] = EMBARRASSING_DISCORD_STAGES[i];
      const detailText = detail.replace(/<user>/g, `<@${target.id}>`);
      const nextEmbed = buildStageEmbed(title, detailText, pct, color);
      await message.edit({ embeds: [nextEmbed] }).catch(() => { });
      await sleep(2200); // ~2.2s between stages
    }

    // After finishing stages, roll success: 1 in 50 chance
    const success = Math.floor(Math.random() * 50) === 0; // true ~2% of time (1/50)

    if (!success) {
      // FAILURE (99%)
      const failEmbed = new EmbedBuilder()
        .setTitle('❌ Hacking Failed')
        .setDescription(`${loadingEmoji}  **99%** — Hacking failed, please check your internet connection. 🛜`)
        .setColor(0xFF0000)
        .setFooter({ text: `Target: ${target.tag}` })
        .setTimestamp();

      await message.edit({ embeds: [failEmbed] }).catch(() => { });
      // auto-delete failure message after 10s
      setTimeout(() => message.delete().catch(() => { }), 10_000);

      // Log failure
      try {
        await logCommand?.(interaction, {
          context: 'hack',
          outcome: 'failed',
          targetId: target.id,
          initiatorId: invoker.id
        });
      } catch (e) { /* ignore logging errors */ }

      return;
    }

    // SUCCESS path (1/50)
    // 1) success embed (light green)
    const successEmbed = new EmbedBuilder()
      .setTitle('✅ Hack Successful')
      .setDescription(`${loadingEmoji}  **100%** — Successful access (simulation).`)
      .setColor(0x7CFC00)
      .setFooter({ text: `Initiator: ${invoker.tag}` })
      .setTimestamp();

    // 2) "you deserve to go to hell" embed (dark red) — still addressing the target as the prank subject
    const deserveEmbed = new EmbedBuilder()
      .setTitle('🔥 Hacking is against Discord TOS')
      .setDescription(`<@${target.id}> — you deserve to go to hell. 🔥`)
      .setColor(0x8B0000)
      .setTimestamp();

    // Edit the existing message to show success, then post the "deserve" embed
    await message.edit({ embeds: [successEmbed] }).catch(() => { });
    const deserveMsg = await interaction.followUp({ embeds: [deserveEmbed], fetchReply: true });

    // schedule deletion of the first two success/deserve embeds after 30s
    setTimeout(() => {
      try { message.delete().catch(() => { }); } catch { }
      try { deserveMsg.delete().catch(() => { }); } catch { }
    }, 30_000);

    // 3) Perform a 60s hell-ban — APPLY TO THE INVOKER (person who ran the command)
    // quick permission checks & fetch guild objects
    const guild = interaction.guild;
    const me = await guild.members.fetchMe();
    if (!me.permissions.has(PermissionsBitField.Flags.ManageRoles) ||
      !me.permissions.has(PermissionsBitField.Flags.ManageChannels)) {
      // cannot perform hell-ban; inform and log, but don't crash
      const info = new EmbedBuilder()
        .setTitle('⚠️ Partial Success')
        .setDescription(`Hack succeeded but I can't place <@${invoker.id}> in Hell because I lack Manage Roles / Manage Channels permissions.`)
        .setColor(0xFFA500)
        .setTimestamp();
      await interaction.followUp({ embeds: [info] }).catch(() => { });
      // Log partial success
      try {
        await logCommand?.(interaction, { context: 'hack', outcome: 'success_no_hell_perms', targetId: target.id, initiatorId: invoker.id });
      } catch { }
      return;
    }

    // fetch invoker as guild member (this is the one who will be hell-banned)
    const invokerMember = await guild.members.fetch(invoker.id).catch(() => null);
    if (!invokerMember) {
      await interaction.followUp({ content: 'Invoker member not found to apply Hell-ban.', ephemeral: true }).catch(() => { });
      return;
    }

    // Hierarchy protection: ensure bot can modify the invoker's roles
    if (invokerMember.roles.highest.position >= me.roles.highest.position) {
      await interaction.followUp({ content: 'Cannot apply Hell-ban due to role hierarchy.', ephemeral: true }).catch(() => { });
      try { await logCommand?.(interaction, { context: 'hack', outcome: 'success_cannot_hell_hierarchy', targetId: target.id, initiatorId: invoker.id }); } catch { }
      return;
    }

    // Check hell role & channel
    const hellRole = guild.roles.cache.get(HELL_ROLE_ID);
    const hellChannel = await guild.channels.fetch(HELL_CHANNEL_ID).catch(() => null);
    if (!hellRole || !hellChannel?.isTextBased?.()) {
      await interaction.followUp({ content: 'Hell role or channel missing; cannot complete automatic Hell-ban.', ephemeral: true }).catch(() => { });
      try { await logCommand?.(interaction, { context: 'hack', outcome: 'success_no_hell_assets', targetId: target.id, initiatorId: invoker.id }); } catch { }
      return;
    }

    // capture current member-specific overwrites for restoration (for invoker)
    const originalOverwrites = new Map();
    for (const [, ch] of guild.channels.cache) {
      try {
        const ow = ch.permissionOverwrites.cache.get(invokerMember.id) || null;
        originalOverwrites.set(ch.id, captureOverwriteData(ow));
      } catch (e) { /* ignore capture errors */ }
    }

    // Give hell role to the INVOKER
    await invokerMember.roles.add(HELL_ROLE_ID, `Automatic Hell-ban due to successful hack simulation (ran by ${invoker.tag})`).catch(async (err) => {
      console.error('failed to add hell role to invoker:', err);
    });

    // restrict channels: hide everything for invoker except hell channel
    for (const [, ch] of guild.channels.cache) {
      try {
        if (ch.id === HELL_CHANNEL_ID) {
          await ch.permissionOverwrites.edit(invokerMember.id, {
            ViewChannel: true,
            SendMessages: true,
            ReadMessageHistory: true
          }).catch(() => { });
        } else {
          await ch.permissionOverwrites.edit(invokerMember.id, {
            ViewChannel: false
          }).catch(() => { });
        }
      } catch (e) {
        console.error('error setting overwrite for channel', ch.id, e);
      }
    }

    // announce hell-ban with a polished embed — reflect that the INVOKER is being sent to Hell
    const hellAnnounceEmbed = new EmbedBuilder()
      .setTitle('🔥 SENT TO HELL 🔥')
      .setDescription(`<@${invoker.id}> has been sentenced to **1 minute** in Hell for running the prank. They can only see <#${HELL_CHANNEL_ID}> for the duration.`)
      .addFields(
        { name: 'Duration', value: '60s', inline: true },
        { name: 'Reason', value: 'Ran successful hack simulation', inline: true }
      )
      .setColor(0xDD2E44)
      .setTimestamp();

    const hellMsg = await interaction.followUp({ embeds: [hellAnnounceEmbed], fetchReply: true }).catch(() => null);

    // start spam every 5 seconds in hell channel
    const spamInterval = setInterval(async () => {
      try { await hellChannel.send(`🔥 <@${invoker.id}> YOU ARE IN HELL 🔥`).catch(() => { }); } catch { }
    }, 5000);

    // Store cleanup state in memory (local to this run)
    const cleanup = async () => {
      try {
        clearInterval(spamInterval);

        // restore overwrites for the invoker
        for (const [, ch] of guild.channels.cache) {
          const saved = originalOverwrites.get(ch.id) || null;
          await restoreOverwrite(ch, invokerMember.id, saved);
        }
        // remove hell role from invoker
        await invokerMember.roles.remove(HELL_ROLE_ID, 'Automated hell-ban expired').catch(() => { });
        // short release notice in hell channel (auto-delete after 5s)
        const note = await hellChannel.send(`<@${invoker.id}> has been released from Hell.`).catch(() => null);
        if (note) setTimeout(() => note.delete().catch(() => { }), 5000);
      } catch (e) {
        console.error('cleanup after hack-hell failed:', e);
      }
    };

    // schedule cleanup after 60s
    setTimeout(async () => {
      await cleanup();
      try {
        await logCommand?.(interaction, { context: 'hack', outcome: 'success_hell_completed', targetId: target.id, initiatorId: invoker.id, duration: 60 });
      } catch { }
    }, 60_000);

    // Log success + actions
    try {
      await logCommand?.(interaction, {
        context: 'hack',
        outcome: 'success_hell_started',
        targetId: target.id,
        initiatorId: invoker.id,
        duration: 60
      });
    } catch (e) { /* ignore */ }

    // done success path
    return;

  } catch (err) {
    console.error('handleHack error:', err);
    if (!interaction.replied) {
      await interaction.reply({ content: '⚠️ Something went wrong running the prank.', ephemeral: true });
    } else {
      await interaction.followUp({ content: '⚠️ Something went wrong running the prank.', ephemeral: true });
    }
  }
}
