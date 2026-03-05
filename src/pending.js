// src/pending.js — Dank Memer: Pending donation tracker
// Tracks and manages pending donations for Dank Memer game events.
import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { ROLE_STAFF as STAFF_ROLE_ID, PENDING_LOG_CHANNEL_ID as LOG_CHANNEL_ID } from './config.js';
const DATA_DIR = path.join(__dirname, '..', 'data');
const STORE_FILE = path.join(DATA_DIR, 'pending.json');

// ---------- Store helpers ----------
async function ensureStore() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try { await fs.access(STORE_FILE); }
  catch { await fs.writeFile(STORE_FILE, JSON.stringify({}), 'utf8'); }
}

async function readStore() {
  await ensureStore();
  const raw = await fs.readFile(STORE_FILE, 'utf8');
  return JSON.parse(raw || '{}');
}

async function writeStore(obj) {
  try {
    await fs.writeFile(STORE_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (err) {
    console.error('❌ Failed writing pending.json:', err);
  }
}

// ---------- Permission check ----------
function isStaffOrAbove(member) {
  if (!member) return false;
  if (member.id === member.guild.ownerId) return true;
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  if (member.roles.cache.has(STAFF_ROLE_ID)) return true;
  return false;
}

// ---------- Parsers & formatters ----------
function parseCoinsM(input) {
  // Accept: "5m", "2.5M", "10b", "6.9B", "1000000"
  const s = (input || '').trim();

  // Million (m/M)
  const mMatch = /^(\d+(\.\d+)?)\s*[mM]$/.exec(s);
  if (mMatch) {
    const millions = parseFloat(mMatch[1]);
    if (!isNaN(millions)) return Math.round(millions * 1_000_000);
  }

  // Billion (b/B)
  const bMatch = /^(\d+(\.\d+)?)\s*[bB]$/.exec(s);
  if (bMatch) {
    const billions = parseFloat(bMatch[1]);
    if (!isNaN(billions)) return Math.round(billions * 1_000_000_000);
  }

  // Plain integer coins
  if (/^\d+$/.test(s)) return parseInt(s, 10);

  return null;
}


// ⬇️⬇️ ONLY CHANGE: upgraded to support 1m / 1b style *for items* too ⬇️⬇️
function parseIntSafe(input, fallback = 1) {
  const s = (input || '').trim();

  // Million (m / M)
  const mMatch = /^(\d+(\.\d+)?)\s*[mM]$/.exec(s);
  if (mMatch) {
    const millions = parseFloat(mMatch[1]);
    if (!isNaN(millions)) return Math.round(millions * 1_000_000);
  }

  // Billion (b / B)
  const bMatch = /^(\d+(\.\d+)?)\s*[bB]$/.exec(s);
  if (bMatch) {
    const billions = parseFloat(bMatch[1]);
    if (!isNaN(billions)) return Math.round(billions * 1_000_000_000);
  }

  // Plain integer
  const num = parseInt(s, 10);
  return Number.isFinite(num) ? num : fallback;
}
// ⬆️⬆️ ONLY CHANGE ENDS ⬆️⬆️

function formatCoinsShort(coins) {
  // Show in "Xm" with up to 2 decimals when >= 1e6, else raw with commas
  if (coins >= 1_000_000) {
    const m = coins / 1_000_000;
    const str = (Math.round(m * 100) / 100).toString();
    return `${str}m`;
  }
  return coins.toLocaleString();
}

function normItemName(name) {
  return (name || '🪙 Coins').trim();
}

function getPendingReport(record) {
  const coins = typeof record.coins === 'number' ? record.coins : 0;
  const itemsObj = record.items || {};
  const itemEntries = Object.values(itemsObj).filter(e => e.qty > 0);

  const parts = [];
  if (coins > 0) parts.push(`**${formatCoinsShort(coins)}** Coins`);

  // Sort items for consistency
  itemEntries.sort((a, b) => a.name.localeCompare(b.name));

  for (const item of itemEntries) {
    parts.push(`**${item.qty}× ${item.name}**`);
  }

  if (parts.length === 0) return 'nothing';

  if (parts.length === 1) return parts[0];
  const last = parts.pop();
  return `${parts.join(', ')} and ${last}`;
}

// ---------- Logging helper ----------
async function sendLog(guild, embed) {
  try {
    const ch = await guild.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
    if (!ch || !ch.isTextBased?.()) return;
    const me = await guild.members.fetchMe();
    const perms = ch.permissionsFor(me);
    if (!perms?.has(PermissionFlagsBits.SendMessages)) return;
    // Embed Links perm would be ideal, but if missing, content fallback could be added later
    await ch.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => { });
  } catch {
    // swallow logging errors
  }
}

// ---------- Slash definition ----------
export const pendingSlash = new SlashCommandBuilder()
  .setName('pending')
  .setDescription('Manage pending donations (staff only).')
  .addSubcommand(sub =>
    sub.setName('add')
      .setDescription('Add a pending donation for a user. Use "<amount>m" for Coins, or provide an item for Items.')
      .addUserOption(opt =>
        opt.setName('user')
          .setDescription('User who owes the donation')
          .setRequired(true))
      .addStringOption(opt =>
        opt.setName('quantity')
          .setDescription('Amount (e.g., 5m for coins, or a number for items)')
          .setRequired(true))
      .addStringOption(opt =>
        opt.setName('item')
          .setDescription('Item name (optional; if provided, stored under Items).')
          .setRequired(false))
  )
  .addSubcommand(sub =>
    sub.setName('remove')
      .setDescription('Remove (all or part of) a pending donation for a user.')
      .addUserOption(opt =>
        opt.setName('user')
          .setDescription('User to adjust')
          .setRequired(true))
      .addStringOption(opt =>
        opt.setName('quantity')
          .setDescription('Amount to remove (e.g., 1m or 500000 for Coins; number for Items; "all" to clear an entry)')
          .setRequired(true))
      .addStringOption(opt =>
        opt.setName('item')
          .setDescription('Item to remove from (omit for Coins).')
          .setRequired(false))
  )
  .addSubcommand(sub =>
    sub.setName('list')
      .setDescription('List pending donations with pagination (public).')
      .addStringOption(opt =>
        opt.setName('type')
          .setDescription('Filter by Coins or Items')
          .addChoices(
            { name: 'Coins', value: 'coins' },
            { name: 'Items', value: 'items' },
          )
          .setRequired(false))
  );

// ---------- Handler ----------
export async function handlePending(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Use this command in a server.', ephemeral: true });
    return;
  }

  const member = interaction.member;
  if (!isStaffOrAbove(member)) {
    await interaction.reply({ content: 'Only staff can use this command.', ephemeral: true });
    return;
  }

  const sub = interaction.options.getSubcommand(true);

  try {
    if (sub === 'add') {
      const user = interaction.options.getUser('user', true);
      const qtyStr = interaction.options.getString('quantity', true).trim();
      const itemOpt = interaction.options.getString('item');
      const item = normItemName(itemOpt);

      const isCoins = itemOpt == null;
      const store = await readStore();

      // init user record
      if (!store[user.id]) {
        store[user.id] = { tag: user.tag, coins: 0, items: {} };
      } else {
        store[user.id].tag = user.tag;
        if (typeof store[user.id].coins !== 'number') store[user.id].coins = 0;
        if (!store[user.id].items || typeof store[user.id].items !== 'object') store[user.id].items = {};
      }

      if (isCoins) {
        const coinsToAdd = parseCoinsM(qtyStr);
        if (coinsToAdd === null) {
          await interaction.reply({
            content: 'Please provide a valid coins amount (e.g., **5m**, **2.5b**, or a plain number) when no item is specified.',
            allowedMentions: { parse: [] }
          });
          return;
        }
        const before = store[user.id].coins;
        store[user.id].coins += coinsToAdd;

        const after = store[user.id].coins;
        await writeStore(store);

        // Public ack
        await interaction.reply({
          content: `✅ Added **${formatCoinsShort(coinsToAdd)}** **Coins** for <@${user.id}>.`,
          allowedMentions: { parse: [] }
        });

        // Log embed
        const embed = new EmbedBuilder()
          .setTitle('📥 Pending Add — Coins')
          .setColor(0x2ecc71)
          .addFields(
            { name: 'Performed By', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Target User', value: `<@${user.id}>`, inline: true },
            { name: 'Amount Added', value: `${formatCoinsShort(coinsToAdd)} (${coinsToAdd.toLocaleString()} coins)`, inline: false },
            { name: 'New Total (Coins)', value: `${formatCoinsShort(after)} (${after.toLocaleString()})`, inline: false },
            { name: 'Previous Total', value: `${formatCoinsShort(before)} (${before.toLocaleString()})`, inline: false },
          )
          .setTimestamp();
        await sendLog(interaction.guild, embed);

        return;
      }

      // Items path
      const qtyNum = parseIntSafe(qtyStr, 1); // ← now understands 1m / 1b for items
      const key = item.toLowerCase();
      const bucket = store[user.id].items;

      const beforeQty = bucket[key]?.qty ?? 0;

      if (!bucket[key]) {
        bucket[key] = { name: item, qty: 0 };
      } else {
        // keep newest casing
        bucket[key].name = item;
      }
      bucket[key].qty += qtyNum;

      await writeStore(store);

      await interaction.reply({
        content: `✅ Added **${qtyNum} × ${item}** to **Items** for <@${user.id}>.`,
        allowedMentions: { parse: [] }
      });

      // Log embed
      const embed = new EmbedBuilder()
        .setTitle('📥 Pending Add — Item')
        .setColor(0x2ecc71)
        .addFields(
          { name: 'Performed By', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Target User', value: `<@${user.id}>`, inline: true },
          { name: 'Item', value: item, inline: true },
          { name: 'Quantity Added', value: `${qtyNum}`, inline: true },
          { name: 'New Total (Item)', value: `${bucket[key].qty}`, inline: true },
          { name: 'Previous Total', value: `${beforeQty}`, inline: true },
        )
        .setTimestamp();
      await sendLog(interaction.guild, embed);

      return;
    }

    if (sub === 'remove') {
      const user = interaction.options.getUser('user', true);
      const qtyStr = interaction.options.getString('quantity', true).trim();
      const itemOpt = interaction.options.getString('item');

      const store = await readStore();

      // Ensure record structure safely
      const record = store[user.id] || { coins: 0, items: {} };
      if (!record.items) record.items = {};
      if (typeof record.coins !== 'number') record.coins = 0;

      const report = getPendingReport(record);

      // 1. If user has absolutely nothing pending
      if (report === 'nothing') {
        await interaction.reply({
          content: `<@${user.id}> don't have any pending left.`,
          allowedMentions: { parse: [] }
        });
        return;
      }

      // If we are here, record effectively exists in store, but we must ensure we write back to the correct path
      if (!store[user.id]) store[user.id] = record;
      // (Though if report != nothing, store[user.id] should logically exist or we just constructed a non-empty record from nothing? 
      // No, we constructed {coins:0...} which returns 'nothing'. So store[user.id] must exist if report != nothing.)

      // Coins removal path
      if (!itemOpt) {
        const before = record.coins;
        let removeAmt = 0;

        if (qtyStr.toLowerCase() === 'all') {
          if (before <= 0) {
            await interaction.reply({
              content: `<@${user.id}> don't have any pending Coins left. (Pending: ${report})`,
              allowedMentions: { parse: [] }
            });
            return;
          }
          removeAmt = before;
        } else {
          const parsed = parseCoinsM(qtyStr);
          if (parsed === null) {
            await interaction.reply({
              content: `Provide a valid coins amount (e.g., **5m**, **2.5b**) for Coins removal.`,
              allowedMentions: { parse: [] }
            });
            return;
          }
          // The check: do they have enough?
          if (parsed > before) {
            await interaction.reply({
              content: `<@${user.id}> only got **${report}** in pending instead of **${formatCoinsShort(parsed)} Coins**.`,
              allowedMentions: { parse: [] }
            });
            return;
          }
          removeAmt = parsed;
        }

        // Apply changes
        store[user.id].coins = before - removeAmt;
        const after = store[user.id].coins;
        await writeStore(store);

        await interaction.reply({
          content: `✅ Removed **${formatCoinsShort(removeAmt)}** from **Coins** for <@${user.id}>. Remaining: **${formatCoinsShort(after)}**.`,
          allowedMentions: { parse: [] }
        });

        // Log
        const embed = new EmbedBuilder()
          .setTitle('🗑️ Pending Remove — Coins')
          .setColor(0xe67e22)
          .addFields(
            { name: 'Performed By', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Target User', value: `<@${user.id}>`, inline: true },
            { name: 'Amount Removed', value: `${formatCoinsShort(removeAmt)} (${removeAmt.toLocaleString()} coins)`, inline: false },
            { name: 'New Total (Coins)', value: `${formatCoinsShort(after)} (${after.toLocaleString()})`, inline: true },
            { name: 'Previous Total', value: `${formatCoinsShort(before)} (${before.toLocaleString()})`, inline: true },
          )
          .setTimestamp();
        await sendLog(interaction.guild, embed);
        return;
      }

      // Items removal path
      const item = normItemName(itemOpt);
      const key = item.toLowerCase();
      const bucket = store[user.id].items;
      const beforeQty = bucket[key]?.qty ?? 0;

      if (beforeQty <= 0) {
        await interaction.reply({
          content: `<@${user.id}> don't have any pending **${item}**. (Pending: ${report})`,
          allowedMentions: { parse: [] }
        });
        return;
      }

      let removeAmt = 0;
      if (qtyStr.toLowerCase() === 'all') {
        removeAmt = beforeQty;
      } else {
        const parsed = parseIntSafe(qtyStr, NaN);
        if (!Number.isFinite(parsed)) {
          await interaction.reply({
            content: `Provide a numeric quantity (or "all") for item removal.`,
            allowedMentions: { parse: [] }
          });
          return;
        }
        if (parsed > beforeQty) {
          await interaction.reply({
            content: `<@${user.id}> only got **${report}** in pending instead of **${parsed}× ${item}**.`,
            allowedMentions: { parse: [] }
          });
          return;
        }
        removeAmt = parsed;
      }

      bucket[key].qty -= removeAmt;
      const afterQty = Math.max(0, bucket[key].qty);
      if (afterQty <= 0) delete bucket[key];

      await writeStore(store);

      await interaction.reply({
        content: `✅ Removed **${removeAmt}** from **${item}** for <@${user.id}>.`,
        allowedMentions: { parse: [] }
      });

      const embed = new EmbedBuilder()
        .setTitle('🗑️ Pending Remove — Item')
        .setColor(0xe67e22)
        .addFields(
          { name: 'Performed By', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Target User', value: `<@${user.id}>`, inline: true },
          { name: 'Item', value: item, inline: true },
          { name: 'Quantity Removed', value: `${removeAmt}`, inline: true },
          { name: 'New Total (Item)', value: `${afterQty}`, inline: true },
          { name: 'Previous Total', value: `${beforeQty}`, inline: true },
        )
        .setTimestamp();
      await sendLog(interaction.guild, embed);

      return;
    }

    if (sub === 'list') {
      const filterType = interaction.options.getString('type'); // 'coins' | 'items' | null

      const store = await readStore();
      const lines = [];

      const pushCoinsLine = (uid, coins) => {
        if (coins > 0) lines.push(`• <@${uid}> — Coins: **${formatCoinsShort(coins)}**`);
      };

      const pushItemsLine = (uid, itemsObj) => {
        const entries = Object.values(itemsObj || {});
        if (!entries.length) return;
        const parts = entries
          .sort((a, b) => a.name.localeCompare(b.name))
          .map(e => `${e.qty}× ${e.name}`);
        if (parts.length) lines.push(`• <@${uid}> — Items: ${parts.join(', ')}`);
      };

      for (const [uid, rec] of Object.entries(store)) {
        const coins = typeof rec.coins === 'number' ? rec.coins : 0;
        const itemsObj = rec.items || {};

        if (!filterType) {
          if (coins > 0 || (itemsObj && Object.keys(itemsObj).length)) {
            if (coins > 0) pushCoinsLine(uid, coins);
            if (Object.keys(itemsObj).length) pushItemsLine(uid, itemsObj);
          }
        } else if (filterType === 'coins') {
          pushCoinsLine(uid, coins);
        } else if (filterType === 'items') {
          pushItemsLine(uid, itemsObj);
        }
      }

      if (lines.length === 0) {
        await interaction.reply({ content: 'There are **no pending donations** for the selected filter.' });
        return;
      }

      // Pagination (10 lines per page)
      const PAGE_SIZE = 10;
      const pages = [];
      for (let i = 0; i < lines.length; i += PAGE_SIZE) {
        pages.push(lines.slice(i, i + PAGE_SIZE));
      }

      const sessionId = `${interaction.id}`; // unique per invocation
      let page = 0;

      const makeEmbed = (pageIndex) => {
        const title = filterType === 'coins' ? '📋 Pending Donations — Coins'
          : filterType === 'items' ? '📋 Pending Donations — Items'
            : '📋 Pending Donations';
        return new EmbedBuilder()
          .setTitle(title)
          .setDescription(pages[pageIndex].join('\n'))
          .setFooter({ text: `Page ${pageIndex + 1} / ${pages.length}` })
          .setColor(0x2B6CB0)
          .setTimestamp();
      };

      const makeRow = (pageIndex) => new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`pending_prev:${sessionId}`)
          .setLabel('Previous')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(pageIndex === 0),
        new ButtonBuilder()
          .setCustomId(`pending_next:${sessionId}`)
          .setLabel('Next')
          .setStyle(ButtonStyle.Primary)
          .setDisabled(pageIndex === pages.length - 1),
      );

      const message = await interaction.reply({
        embeds: [makeEmbed(page)],
        components: [makeRow(page)],
        allowedMentions: { parse: [] }, // show mentions as text without pinging
      });

      // Collector for this session (public message; guard with staff check)
      const collector = message.createMessageComponentCollector({ time: 5 * 60 * 1000 });

      collector.on('collect', async (btn) => {
        try {
          if (!isStaffOrAbove(btn.member)) {
            await btn.reply({ content: 'Only staff can use these buttons.', ephemeral: true });
            return;
          }
          const [key, sid] = btn.customId.split(':');
          if (sid !== sessionId) {
            await btn.reply({ content: 'This paginator has expired.', ephemeral: true });
            return;
          }

          if (key === 'pending_prev' && page > 0) page -= 1;
          if (key === 'pending_next' && page < pages.length - 1) page += 1;

          await btn.update({
            embeds: [makeEmbed(page)],
            components: [makeRow(page)],
          });
        } catch {
          // ignore
        }
      });

      collector.on('end', async () => {
        try { await message.edit({ components: [] }).catch(() => { }); } catch { }
      });

      return;
    }
  } catch (err) {
    console.error('handlePending error:', err);
    if (!interaction.replied) {
      await interaction.reply({ content: 'Something went wrong handling /pending.' });
    }
  }
}
