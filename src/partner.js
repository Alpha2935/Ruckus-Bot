// src/partner.js
// /partner channel — auto-create a partnership channel with sticky role-selection embed
// ESM module for discord.js v14

import {
    SlashCommandBuilder,
    PermissionFlagsBits,
    PermissionsBitField,
    EmbedBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
} from 'discord.js';

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

/* ═══════════════════════════════════════════
 * CONSTANTS & CONFIG
 * ═══════════════════════════════════════════ */

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DATA_DIR = join(__dirname, '..', 'data');
const DATA_FILE = join(DATA_DIR, 'partner-channels.json');

import {
    PARTNER_CATEGORY_ID,
    PARTNER_LOG_CHANNEL_ID,
    ROLE_HEAD_PMAN,
    ROLE_QUARANTINED,
    ROLE_MUTED,
    ROLE_MYUU_GEEZERS,
    ROLE_HC_PLAYERS,
    ROLE_RUMBLE_PLAYER,
    ROLE_MAFIA_PLAYER,
    ROLE_OWO_PLAYER,
    ROLE_MINECRAFT_PLAYER,
    ROLE_HANDCRICKET_PING,
    ROLE_PARTNERSHIP_MEMBERS,
    ROLE_DANK_PLAYER,
    ROLE_MYUU_PLAYER,
    PARTNER_PING_ROLE_CHOICES as PING_ROLE_CHOICES,
} from './config.js';

// ---------- Roles available in the sticky embed buttons ----------
const EMBED_ROLE_BUTTONS = [
    { id: ROLE_MAFIA_PLAYER, label: 'Mafia Player', emoji: '🎭' },
    { id: ROLE_HC_PLAYERS, label: 'HC Players', emoji: '🏏' },
    { id: ROLE_OWO_PLAYER, label: 'OwO Player', emoji: '🐾' },
    { id: ROLE_MINECRAFT_PLAYER, label: 'Minecraft Player', emoji: '⛏️' },
    { id: ROLE_RUMBLE_PLAYER, label: 'Rumble Player', emoji: '⚔️' },
    { id: ROLE_HANDCRICKET_PING, label: 'Handcricket Ping', emoji: '🏏' },
    { id: ROLE_MYUU_PLAYER, label: 'Myuu Player', emoji: '🐉' },
];

// Custom ID prefix so index.js can route button clicks here
const BUTTON_PREFIX = 'partner:role:';

/* ═══════════════════════════════════════════
 * DATA PERSISTENCE — tracked partner channels
 * ═══════════════════════════════════════════ */

function loadData() {
    try {
        if (!existsSync(DATA_FILE)) return {};
        return JSON.parse(readFileSync(DATA_FILE, 'utf-8'));
    } catch {
        return {};
    }
}

function saveData(data) {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

function trackChannel(channelId, stickyMessageId, expiresAt) {
    const data = loadData();
    data[channelId] = { stickyMessageId, createdAt: Date.now(), expiresAt };
    saveData(data);
}

function removeTracked(channelId) {
    const data = loadData();
    delete data[channelId];
    saveData(data);
}

function getTracked(channelId) {
    return loadData()[channelId] ?? null;
}

function updateStickyId(channelId, newMessageId) {
    const data = loadData();
    if (data[channelId]) {
        data[channelId].stickyMessageId = newMessageId;
        saveData(data);
    }
}

/* ═══════════════════════════════════════════
 * AUTO-DELETE SCHEDULER
 * ═══════════════════════════════════════════ */

const _deleteTimers = new Map(); // channelId → timeoutId

/**
 * Schedule a channel for deletion at the given timestamp.
 * Safe to call multiple times — previous timer is cleared.
 */
function scheduleChannelDeletion(client, channelId, expiresAt) {
    // Clear any existing timer for this channel
    if (_deleteTimers.has(channelId)) {
        clearTimeout(_deleteTimers.get(channelId));
    }

    const delay = Math.max(expiresAt - Date.now(), 0);
    console.log(`[partner] ⏰ Channel ${channelId} scheduled for deletion in ${Math.round(delay / 60000)} min`);

    const timer = setTimeout(async () => {
        _deleteTimers.delete(channelId);
        try {
            const channel = await client.channels.fetch(channelId).catch(() => null);
            if (channel) {
                await channel.delete('Partnership duration expired — auto-delete').catch(err => {
                    console.error(`[partner] Failed to delete channel ${channelId}:`, err);
                });
                console.log(`[partner] 🗑️ Auto-deleted channel ${channelId}`);
            }
        } catch (err) {
            console.error(`[partner] Auto-delete error for ${channelId}:`, err);
        }
        // Remove from persistence regardless
        removeTracked(channelId);
    }, delay);

    _deleteTimers.set(channelId, timer);
}

/**
 * Called once on bot ready — reschedules deletion for all tracked channels
 * that have an expiresAt. Channels that already expired are deleted immediately.
 */
export function rescheduleAllDeletions(client) {
    const data = loadData();
    let count = 0;
    for (const [channelId, entry] of Object.entries(data)) {
        if (entry.expiresAt) {
            scheduleChannelDeletion(client, channelId, entry.expiresAt);
            count++;
        }
    }
    if (count) console.log(`[partner] 🔄 Rescheduled ${count} channel deletion(s) after restart`);
}

/* ═══════════════════════════════════════════
 * EMBED & BUTTON BUILDERS
 * ═══════════════════════════════════════════ */

function buildStickyEmbed() {
    const roleList = EMBED_ROLE_BUTTONS
        .map(r => `${r.emoji}  **${r.label}**`)
        .join('\n');

    return new EmbedBuilder()
        .setColor(0x2b2d31)
        .setDescription(
            [
                '```',
                '╔═══════════════════════════════════════════════════╗',
                '║    ⚠ TAKE A ROLE TO AVOID PARTNERSHIP PINGS  ⚠   ║',
                '╚═══════════════════════════════════════════════════╝',
                '```',
                roleList,
            ].join('\n')
        )
        .setFooter({ text: '🤝 Ruckus • Partnership System' })
        .setTimestamp();
}

function buildStickyRows() {
    const rows = [];
    // Max 5 buttons per row → 2 rows (4 + 3)
    const row1Roles = EMBED_ROLE_BUTTONS.slice(0, 4);
    const row2Roles = EMBED_ROLE_BUTTONS.slice(4);

    const row1 = new ActionRowBuilder().addComponents(
        ...row1Roles.map(r =>
            new ButtonBuilder()
                .setCustomId(`${BUTTON_PREFIX}${r.id}`)
                .setLabel(r.label)
                .setEmoji(r.emoji)
                .setStyle(ButtonStyle.Secondary)
        )
    );
    rows.push(row1);

    if (row2Roles.length) {
        const row2 = new ActionRowBuilder().addComponents(
            ...row2Roles.map(r =>
                new ButtonBuilder()
                    .setCustomId(`${BUTTON_PREFIX}${r.id}`)
                    .setLabel(r.label)
                    .setEmoji(r.emoji)
                    .setStyle(ButtonStyle.Secondary)
            )
        );
        rows.push(row2);
    }

    return rows;
}

/* ═══════════════════════════════════════════
 * SLASH COMMAND BUILDER
 * ═══════════════════════════════════════════ */

export const partnerSlash = new SlashCommandBuilder()
    .setName('partner')
    .setDescription('Partnership management commands.')
    .addSubcommand(sc =>
        sc
            .setName('channel')
            .setDescription('Create a new partnership channel with role-selection embed.')
            .addStringOption(opt =>
                opt
                    .setName('channel_name')
                    .setDescription('Name for the new partnership channel')
                    .setRequired(true)
            )
            .addStringOption(opt =>
                opt
                    .setName('server_name')
                    .setDescription('Name of the partner server')
                    .setRequired(true)
            )
            .addIntegerOption(opt =>
                opt
                    .setName('member_count')
                    .setDescription('Member count of the partner server')
                    .setRequired(true)
                    .setMinValue(1)
            )
            .addIntegerOption(opt =>
                opt
                    .setName('days')
                    .setDescription('(Optional) Number of days for the partnership (default: 6 hours)')
                    .setRequired(false)
                    .setMinValue(1)
                    .setMaxValue(365)
            )
    );

/* ═══════════════════════════════════════════
 * SLASH COMMAND HANDLER
 * ═══════════════════════════════════════════ */

export async function handlePartnerSlash(interaction) {
    try {
        if (!interaction.isChatInputCommand() || interaction.commandName !== 'partner') return;

        // ── Permission check: Head Pman only ──
        const member = interaction.member;
        if (!member?.roles?.cache?.has(ROLE_HEAD_PMAN)) {
            return interaction.reply({
                content: '🚫 Only **Head Pman** (<@&' + ROLE_HEAD_PMAN + '>) can use this command.',
                ephemeral: true,
            });
        }

        const sub = interaction.options.getSubcommand();
        if (sub !== 'channel') return;

        // Defer — channel creation can take a moment
        await interaction.deferReply({ ephemeral: true });

        const channelName = interaction.options.getString('channel_name', true);
        const serverName = interaction.options.getString('server_name', true);
        const memberCount = interaction.options.getInteger('member_count', true);
        const days = interaction.options.getInteger('days', false); // null if not provided
        const guild = interaction.guild;

        if (!guild) {
            return interaction.editReply({ content: '❌ This command can only be used in a server.' });
        }

        // ── Create the channel under the partner category (inherits its permissions) ──
        let newChannel;
        try {
            newChannel = await guild.channels.create({
                name: channelName,
                type: ChannelType.GuildText,
                parent: PARTNER_CATEGORY_ID,
                reason: `Partnership channel created by ${interaction.user.tag}${days ? ` (${days} days)` : ' (6 hours)'}`,
            });

            // Sync permissions with the category so they are exactly the same
            await newChannel.lockPermissions();
        } catch (err) {
            console.error('[partner] Channel creation failed:', err);
            return interaction.editReply({
                content: '❌ Failed to create the channel. Make sure I have **Manage Channels** permission and my role is high enough.',
            });
        }

        // ── Send the sticky embed ──
        let stickyMsg;
        try {
            const embed = buildStickyEmbed();
            const rows = buildStickyRows();
            stickyMsg = await newChannel.send({ embeds: [embed], components: rows });
        } catch (err) {
            console.error('[partner] Sticky embed send failed:', err);
            return interaction.editReply({
                content: `⚠️ Channel <#${newChannel.id}> was created but I couldn't send the sticky embed. Check my Send Messages / Embed Links permissions.`,
            });
        }

        // ── Track the channel with expiry ──
        // Default duration: 6 hours if 'days' is not provided
        const durationMs = days
            ? days * 24 * 60 * 60 * 1000
            : 6 * 60 * 60 * 1000; // 6 hours default
        const durationLabel = days
            ? `${days} day${days > 1 ? 's' : ''}`
            : '6 hours (default)';

        const expiresAt = Date.now() + durationMs;
        trackChannel(newChannel.id, stickyMsg.id, expiresAt);

        // ── Schedule auto-deletion ──
        scheduleChannelDeletion(interaction.client, newChannel.id, expiresAt);

        // ── Send partner log embed ──
        try {
            const logChannel = await interaction.client.channels.fetch(PARTNER_LOG_CHANNEL_ID).catch(() => null);
            if (logChannel) {
                const logEmbed = new EmbedBuilder()
                    .setColor(0x5865f2)
                    .setTitle('📋  Partner Channel Log')
                    .addFields(
                        { name: '👤 Used By', value: `${interaction.user} (${interaction.user.tag})`, inline: true },
                        { name: '🕐 When', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true },
                        { name: '📅 Duration', value: durationLabel, inline: true },
                        { name: '🏷️ Server Name', value: serverName, inline: true },
                        { name: '👥 Member Count', value: memberCount.toLocaleString(), inline: true },
                    )
                    .setFooter({ text: '🤝 Ruckus • Partnership Logs' })
                    .setTimestamp();
                await logChannel.send({ embeds: [logEmbed] });
            }
        } catch (err) {
            console.error('[partner] Failed to send partner log:', err);
        }

        // ── Confirmation ──
        const expiryTimestamp = Math.floor(expiresAt / 1000);
        const confirmEmbed = new EmbedBuilder()
            .setColor(0x57f287)
            .setTitle('✅  Partnership Channel Created')
            .setDescription(
                [
                    `📁 **Channel:** <#${newChannel.id}>`,
                    `📂 **Category:** <#${PARTNER_CATEGORY_ID}>`,
                    `🏷️ **Server Name:** ${serverName}`,
                    `👥 **Member Count:** ${memberCount.toLocaleString()}`,
                    `📅 **Duration:** ${durationLabel}`,
                    `🕐 **Auto-deletes:** <t:${expiryTimestamp}:R> (<t:${expiryTimestamp}:F>)`,
                    '',
                    '🎮 The role-selection sticky embed is live!',
                ].join('\n')
            )
            .setTimestamp();

        return interaction.editReply({ embeds: [confirmEmbed] });

    } catch (err) {
        console.error('handlePartnerSlash error:', err);
        if (interaction.deferred || interaction.replied) {
            try { await interaction.editReply({ content: '❌ Something went wrong.' }); } catch { }
        } else {
            try { await interaction.reply({ content: '❌ Something went wrong.', ephemeral: true }); } catch { }
        }
    }
}

/* ═══════════════════════════════════════════
 * BUTTON (COMPONENT) HANDLER — role toggle
 * ═══════════════════════════════════════════ */

export async function handlePartnerComponent(interaction) {
    if (!interaction.isButton?.() || !interaction.isButton()) return;
    if (!interaction.customId.startsWith(BUTTON_PREFIX)) return;

    const roleId = interaction.customId.slice(BUTTON_PREFIX.length);
    const roleMeta = EMBED_ROLE_BUTTONS.find(r => r.id === roleId);
    if (!roleMeta) {
        return interaction.reply({ content: '❌ Unknown role.', ephemeral: true });
    }

    const member = interaction.member;
    if (!member || !interaction.guild) {
        return interaction.reply({ content: '❌ This can only be used in a server.', ephemeral: true });
    }

    // Check bot can manage roles
    const me = interaction.guild.members.me;
    if (!me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
        return interaction.reply({
            content: '⚠️ I need **Manage Roles** permission. Please contact an admin.',
            ephemeral: true,
        });
    }

    try {
        const hasRole = member.roles.cache.has(roleId);

        if (hasRole) {
            await member.roles.remove(roleId, 'Partner channel role toggle');
            return interaction.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(0xed4245)
                        .setDescription(`${roleMeta.emoji} **${roleMeta.label}** has been **removed**.`)
                ],
                ephemeral: true,
            });
        } else {
            await member.roles.add(roleId, 'Partner channel role toggle');
            return interaction.reply({
                embeds: [
                    new EmbedBuilder()
                        .setColor(0x57f287)
                        .setDescription(`${roleMeta.emoji} **${roleMeta.label}** has been **added**!`)
                ],
                ephemeral: true,
            });
        }
    } catch (err) {
        console.error('[partner] Role toggle failed:', err);
        return interaction.reply({
            content: '❌ I couldn\'t update your role. My role might be too low in the hierarchy. Please contact an admin.',
            ephemeral: true,
        });
    }
}

/* ═══════════════════════════════════════════
 * STICKY MESSAGE HANDLER — messageCreate hook
 * Race-safe: per-channel lock + debounce + cleanup sweep
 * ═══════════════════════════════════════════ */

// Per-channel mutex: prevents two refreshes from running at the same time
const _locks = new Map();           // channelId → Promise
// Per-channel debounce: coalesces rapid-fire messages into one refresh
const _debounceTimers = new Map();  // channelId → timeoutId

const DEBOUNCE_MS = 500; // wait 500ms after the last message before refreshing

export async function onPartnerMessage(message) {
    // Ignore bots (including ourselves) and DMs
    if (message.author.bot || !message.guild) return;

    const channelId = message.channel.id;
    const tracked = getTracked(channelId);
    if (!tracked) return; // not a partner channel

    // ── Debounce: reset the timer on every new message ──
    if (_debounceTimers.has(channelId)) {
        clearTimeout(_debounceTimers.get(channelId));
    }

    _debounceTimers.set(channelId, setTimeout(() => {
        _debounceTimers.delete(channelId);
        _refreshSticky(message.channel);
    }, DEBOUNCE_MS));
}

/** Acquire a per-channel lock, run `fn`, then release. */
async function _withLock(channelId, fn) {
    // Wait for any in-flight refresh to finish first
    while (_locks.has(channelId)) {
        await _locks.get(channelId).catch(() => { });
    }

    let resolve;
    const gate = new Promise(r => { resolve = r; });
    _locks.set(channelId, gate);

    try {
        await fn();
    } finally {
        _locks.delete(channelId);
        resolve();
    }
}

/** The actual sticky refresh — runs under a lock so it never overlaps. */
async function _refreshSticky(channel) {
    const channelId = channel.id;

    await _withLock(channelId, async () => {
        try {
            const tracked = getTracked(channelId);
            if (!tracked) return;

            // 1. Delete the tracked sticky message
            try {
                const oldMsg = await channel.messages.fetch(tracked.stickyMessageId).catch(() => null);
                if (oldMsg) await oldMsg.delete().catch(() => { });
            } catch { }

            // 2. Cleanup sweep — delete ANY other bot embeds that slipped through
            //    (handles the duplicate-embed edge case)
            try {
                const recent = await channel.messages.fetch({ limit: 15 });
                const botId = channel.client.user?.id;
                const stale = recent.filter(
                    m => m.author.id === botId && m.embeds.length > 0 && m.id !== tracked.stickyMessageId
                );
                for (const [, msg] of stale) {
                    await msg.delete().catch(() => { });
                }
            } catch { }

            // 3. Send the fresh sticky embed
            const embed = buildStickyEmbed();
            const rows = buildStickyRows();
            const newMsg = await channel.send({ embeds: [embed], components: rows });

            // 4. Persist the new message ID
            updateStickyId(channelId, newMsg.id);
        } catch (err) {
            console.error('[partner] Sticky refresh failed:', err);
        }
    });
}

/* ═══════════════════════════════════════════
 * EXPORTS
 * ═══════════════════════════════════════════ */
export const data = partnerSlash;
export const execute = handlePartnerSlash;