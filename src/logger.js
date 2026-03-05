// src/logger.js
import { EmbedBuilder } from 'discord.js';
import {
  LOG_CHANNEL_ID,
  MENTIONROLE_LOG_CHANNEL_ID,
} from './config.js';

// Commands that already call logCommand with a rich ctx object.
// If we receive an *empty* ctx for these (i.e., from index.js), we skip to avoid duplicate logs.
const DETAILED_COMMANDS = new Set([
  'say',
  'xpbattle',
  'shut',
  'bully',
  'compliment-chain',
  'giffight',
  'gifevent',
  'expose',
  'embarrass',
  'last-seen',
  'hack',
  'hell-ban',
  'mdono',
  'gdono',
  'mentionrole',
  'partner',
]);

const ts = (d = Date.now()) => `<t:${Math.floor(d / 1000)}:f>`; // Discord timestamp

const formatDuration = (sec) =>
  typeof sec === 'number' && isFinite(sec) && sec > 0 ? `${sec}s` : '—';

const tsFromNow = (sec) =>
  typeof sec === 'number' && isFinite(sec) && sec > 0
    ? ts(Date.now() + sec * 1000)
    : '—';

export async function logCommand(interaction, ctx = {}) {
  try {
    const cmd = interaction.commandName;

    // Avoid duplicate logs:
    // if ctx is empty and this command has its own detailed log call, skip the generic index.js call.
    const hasCtx = ctx && Object.keys(ctx).length > 0;
    if (!hasCtx && DETAILED_COMMANDS.has(cmd)) return;

    // Choose channel: mentionrole logs go to a dedicated channel
    const targetLogChannelId =
      cmd === 'mentionrole' ? MENTIONROLE_LOG_CHANNEL_ID : LOG_CHANNEL_ID;

    const logCh = await interaction.client.channels
      .fetch(targetLogChannelId)
      .catch(() => null);
    if (!logCh || !logCh.isTextBased()) return;

    const channelId = ctx.channelId ?? interaction.channelId ?? null;

    const common = [
      {
        name: 'User',
        value: `${interaction.user.tag} (<@${interaction.user.id}>)`,
        inline: true,
      },
      {
        name: 'Channel',
        value: channelId ? `<#${channelId}>` : 'DM / Unknown',
        inline: true,
      },
      { name: 'Requested At', value: ts(), inline: true },
    ];

    const embed = new EmbedBuilder()
      .setTitle('📜 Command Log')
      .setColor(0x00bfff)
      .addFields({ name: 'Command', value: `/${cmd}`, inline: true });

    switch (cmd) {
      // =========================================================
      // SAY
      // =========================================================
      case 'say': {
        const text = String(ctx.text ?? '').slice(0, 1900) || '—';
        embed.addFields(
          ...common,
          {
            name: 'Message',
            value: text,
            inline: false,
          },
        );
        break;
      }

      // =========================================================
      // XPBATTLE
      // =========================================================
      case 'xpbattle': {
        const targetId = ctx.targetId;
        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Winner Buff Duration',
            value: '60s (10x XP)',
            inline: true,
          },
          {
            name: 'Loser Penalty Duration',
            value: '60s (No XP)',
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // SHUT
      // =========================================================
      case 'shut': {
        const targetId = ctx.targetId;
        const durationSec = ctx.durationSec ?? 0;
        const isBlocked = durationSec === 0;

        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Result',
            value: isBlocked
              ? '❌ Blocked (Staff immunity)'
              : '✅ Muted',
            inline: true,
          },
          {
            name: 'Mute Duration',
            value: formatDuration(durationSec),
            inline: true,
          },
          {
            name: 'Unmute At',
            value: tsFromNow(durationSec),
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // BULLY
      // =========================================================
      case 'bully': {
        const targetId = ctx.targetId;
        const durationSec = ctx.durationSec ?? 0;
        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Bully Duration',
            value: formatDuration(durationSec),
            inline: true,
          },
          {
            name: 'Bully Ends At',
            value: tsFromNow(durationSec),
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // COMPLIMENT-CHAIN
      // (only detailed logs when ctx has timeoutSec/maxLen;
      // generic index.js logs are skipped to avoid duplicates)
      // =========================================================
      case 'compliment-chain': {
        const timeoutSec = ctx.timeoutSec;
        const maxLen = ctx.maxLen;
        embed.addFields(
          ...common,
          {
            name: 'Mode',
            value:
              typeof timeoutSec === 'number' || typeof maxLen === 'number'
                ? 'start'
                : 'stats',
            inline: true,
          },
          {
            name: 'Chain Timeout',
            value: formatDuration(timeoutSec),
            inline: true,
          },
          {
            name: 'Max Length',
            value: maxLen ? String(maxLen) : '—',
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // EXPOSE
      // =========================================================
      case 'expose': {
        const targetId = ctx.targetId;
        const line =
          ctx.details?.line?.slice(0, 1900) ||
          '—';
        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Exposed Line',
            value: line,
            inline: false,
          },
        );
        break;
      }

      // =========================================================
      // GIFFIGHT
      // =========================================================
      case 'giffight': {
        const targetId = ctx.targetId;
        const theme = ctx.theme || interaction.options.getString('theme', false) || '—';
        const voteTimeOpt = interaction.options.getInteger('vote-time', false);
        const voteTimeSec =
          typeof voteTimeOpt === 'number' && isFinite(voteTimeOpt)
            ? voteTimeOpt
            : undefined;

        embed.addFields(
          ...common,
          {
            name: 'Opponent',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Theme',
            value: theme,
            inline: true,
          },
          {
            name: 'Vote Time',
            value: voteTimeSec ? `${voteTimeSec}s` : '—',
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // GIFEVENT
      // =========================================================
      case 'gifevent': {
        const targets = Array.isArray(ctx.targets) ? ctx.targets : [];
        const challengerId = targets[0];
        const targetId = targets[1];
        const theme = ctx.theme || interaction.options.getString('theme', false) || '—';
        const voteTimeMs = ctx.voteTime;
        const voteTimeSec =
          typeof voteTimeMs === 'number' && isFinite(voteTimeMs)
            ? Math.round(voteTimeMs / 1000)
            : undefined;

        embed.addFields(
          ...common,
          {
            name: 'Challenger',
            value: challengerId ? `<@${challengerId}>` : `<@${interaction.user.id}>`,
            inline: true,
          },
          {
            name: 'Opponent',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Theme',
            value: theme,
            inline: true,
          },
          {
            name: 'Vote Time',
            value: voteTimeSec ? `${voteTimeSec}s` : '—',
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // EMBARRASS
      // =========================================================
      case 'embarrass': {
        const targetId = ctx.targetId;
        const roleId = ctx.roleId;
        const durationSec = ctx.durationSec ?? 0;
        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Role Given',
            value: roleId ? `<@&${roleId}>` : '—',
            inline: true,
          },
          {
            name: 'Duration',
            value: formatDuration(durationSec),
            inline: true,
          },
          {
            name: 'Expires At',
            value: tsFromNow(durationSec),
            inline: true,
          },
        );
        break;
      }

      // =========================================================
      // LAST-SEEN
      // =========================================================
      case 'last-seen': {
        const targetId = ctx.targetId;
        const found = !!ctx.found;
        const lastTs = ctx.lastSeenTs;
        const seenChannelId = ctx.channelId;

        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Found?',
            value: found ? '✅ Yes' : '❌ No',
            inline: true,
          },
        );

        if (found) {
          embed.addFields(
            {
              name: 'Last Seen At',
              value: ts(lastTs),
              inline: true,
            },
            {
              name: 'Last Seen In',
              value: seenChannelId ? `<#${seenChannelId}>` : '—',
              inline: true,
            },
          );
        }
        break;
      }

      // =========================================================
      // HACK
      // =========================================================
      case 'hack': {
        const targetId = ctx.targetId;
        const initiatorId = ctx.initiatorId;
        const outcome = ctx.outcome || '—';
        const durationSec =
          typeof ctx.duration === 'number' ? ctx.duration : undefined;

        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Initiator',
            value: initiatorId ? `<@${initiatorId}>` : `<@${interaction.user.id}>`,
            inline: true,
          },
          {
            name: 'Outcome',
            value: outcome,
            inline: true,
          },
        );

        if (durationSec) {
          embed.addFields(
            {
              name: 'Duration',
              value: formatDuration(durationSec),
              inline: true,
            },
            {
              name: 'Ends At',
              value: tsFromNow(durationSec),
              inline: true,
            },
          );
        }
        break;
      }

      // =========================================================
      // HELL-BAN
      // =========================================================
      case 'hell-ban': {
        const targetId = ctx.targetId;
        const outcome = ctx.outcome || '—'; // 'started' | 'released'
        const durationSec = ctx.duration ?? 0;

        embed.addFields(
          ...common,
          {
            name: 'Target',
            value: targetId ? `<@${targetId}>` : '—',
            inline: true,
          },
          {
            name: 'Outcome',
            value:
              outcome === 'started'
                ? '🔥 Ban started'
                : outcome === 'released'
                  ? '✅ Released'
                  : outcome,
            inline: true,
          },
          {
            name: 'Hell Duration',
            value: formatDuration(durationSec),
            inline: true,
          },
        );

        if (outcome === 'started' && durationSec > 0) {
          embed.addFields({
            name: 'Release At',
            value: tsFromNow(durationSec),
            inline: true,
          });
        }
        break;
      }

      // =========================================================
      // GDONO (Giveaway donation)
      // =========================================================
      case 'gdono': {
        const prize = ctx.prize || interaction.options.getString('prize', false) || '—';
        const durationSec =
          typeof ctx.duration === 'number' ? ctx.duration : undefined;
        const hasMessage = !!ctx.hasMessage;
        const hasRequirement = !!ctx.hasRequirement;
        const userMessage =
          interaction.options?.getString('message', false) || null;
        const requirement =
          interaction.options?.getString('requirement', false) || null;

        embed.addFields(
          ...common,
          {
            name: 'Prize',
            value: prize,
            inline: true,
          },
          {
            name: 'Has Message?',
            value: hasMessage ? '✅ Yes' : '❌ No',
            inline: true,
          },
          {
            name: 'Has Requirement?',
            value: hasRequirement ? '✅ Yes' : '❌ No',
            inline: true,
          },
        );

        if (durationSec) {
          embed.addFields({
            name: 'Timeout Duration',
            value: formatDuration(durationSec),
            inline: true,
          });
        }

        if (userMessage) {
          embed.addFields({
            name: 'Message',
            value: userMessage.slice(0, 1000),
            inline: false,
          });
        }
        if (requirement) {
          embed.addFields({
            name: 'Requirement',
            value: requirement.slice(0, 1000),
            inline: false,
          });
        }
        break;
      }

      // =========================================================
      // MDONO (Mafia donation)
      // =========================================================
      case 'mdono': {
        const prize = ctx.prize || interaction.options.getString('prize', false) || '—';
        const hasMessage = !!ctx.hasMessage;
        const hasRequirement = !!ctx.hasRequirement;
        const userMessage =
          interaction.options?.getString('message', false) || null;
        const requirement =
          interaction.options?.getString('requirement', false) || null;

        embed.addFields(
          ...common,
          {
            name: 'Event',
            value: ctx.eventName || 'Mafia',
            inline: true,
          },
          {
            name: 'Prize',
            value: prize,
            inline: true,
          },
          {
            name: 'Has Message?',
            value: hasMessage ? '✅ Yes' : '❌ No',
            inline: true,
          },
          {
            name: 'Has Requirement?',
            value: hasRequirement ? '✅ Yes' : '❌ No',
            inline: true,
          },
        );

        if (userMessage) {
          embed.addFields({
            name: 'Message',
            value: userMessage.slice(0, 1000),
            inline: false,
          });
        }
        if (requirement) {
          embed.addFields({
            name: 'Requirement',
            value: requirement.slice(0, 1000),
            inline: false,
          });
        }
        break;
      }

      // =========================================================
      // MENTIONROLE
      // (All logs go to 843413846265167882)
      // =========================================================
      case 'mentionrole': {
        // Try ctx first, fall back to options
        const pingRoleIds = Array.isArray(ctx.pingRoleIds)
          ? ctx.pingRoleIds
          : (() => {
            const raw = interaction.options.getString('ping', false);
            return raw
              ? raw
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
              : [];
          })();

        const eventName =
          ctx.eventName || interaction.options.getString('event', false) || '—';
        const prize = interaction.options.getString('prize', false) || '—';
        const donorUser = interaction.options.getUser('donor', false);
        const requirement =
          interaction.options.getString('requirement', false) || '—';

        const pingDisplay =
          pingRoleIds.length > 0
            ? pingRoleIds.map((id) => `<@&${id}>`).join(' ')
            : '—';

        embed.addFields(
          ...common,
          {
            name: 'Pinged Roles',
            value: pingDisplay,
            inline: false,
          },
          {
            name: 'Event',
            value: eventName,
            inline: true,
          },
          {
            name: 'Prize',
            value: prize,
            inline: true,
          },
          {
            name: 'Donor',
            value: donorUser ? `<@${donorUser.id}>` : '—',
            inline: true,
          },
          {
            name: 'Requirement',
            value: requirement,
            inline: false,
          },
        );
        break;
      }

      // =========================================================
      // DEFAULT: generic log for leftover commands (edono, pending, set-status, about, snipe, etc.)
      // =========================================================
      default: {
        embed.addFields(...common);
      }
    }

    embed.setTimestamp();

    await logCh.send({
      embeds: [embed],
      // show mentions in text, but don't ping
      allowedMentions: { parse: [] },
    });
  } catch (e) {
    console.error('logCommand error:', e);
  }
}
