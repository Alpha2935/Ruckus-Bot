// src/config.js
// Centralized configuration — all Discord IDs are read from environment variables.
// Copy .env.example to .env and fill in your server's IDs before running the bot.

import 'dotenv/config';

const env = (key, fallback = '') => process.env[key] || fallback;
const envList = (key) => (process.env[key] || '').split(',').map(s => s.trim()).filter(Boolean);

// ═══════════════════════════════════════
// SHARED ROLES (used across many commands)
// ═══════════════════════════════════════
export const ROLE_ADMIN = env('ROLE_ADMIN');
export const ROLE_STAFF = env('ROLE_STAFF');
export const ROLE_MODERATOR = env('ROLE_MODERATOR');
export const ROLE_MUTED = env('ROLE_MUTED');
export const HEAD_ADMIN_ROLE = env('HEAD_ADMIN_ROLE');

// ═══════════════════════════════════════
// LOGGING
// ═══════════════════════════════════════
export const LOG_CHANNEL_ID = env('LOG_CHANNEL_ID');
export const MENTIONROLE_LOG_CHANNEL_ID = env('MENTIONROLE_LOG_CHANNEL_ID');

// ═══════════════════════════════════════
// /shut — Per-command roles
// ═══════════════════════════════════════
export const SHUT_ALLOWED_ROLES = envList('SHUT_ALLOWED_ROLES');
export const SHUT_IMMUNE_ROLES = envList('SHUT_IMMUNE_ROLES');

// ═══════════════════════════════════════
// /bully — Per-command roles
// ═══════════════════════════════════════
export const BULLY_ALLOWED_ROLES = envList('BULLY_ALLOWED_ROLES');
export const BULLY_IMMUNE_ROLES = envList('BULLY_IMMUNE_ROLES');

// ═══════════════════════════════════════
// /say — Per-command roles
// ═══════════════════════════════════════
export const SAY_ALLOWED_ROLES = envList('SAY_ALLOWED_ROLES');

// ═══════════════════════════════════════
// /expose — Per-command roles
// ═══════════════════════════════════════
export const EXPOSE_ALLOWED_ROLES = envList('EXPOSE_ALLOWED_ROLES');

// ═══════════════════════════════════════
// /giffight — Per-command roles
// ═══════════════════════════════════════
export const GIFFIGHT_ALLOWED_ROLES = envList('GIFFIGHT_ALLOWED_ROLES');

// ═══════════════════════════════════════
// /last-seen — Per-command roles
// ═══════════════════════════════════════
export const LASTSEEN_ALLOWED_ROLES = envList('LASTSEEN_ALLOWED_ROLES');

// ═══════════════════════════════════════
// /xpbattle — Winner/Loser roles
// ═══════════════════════════════════════
export const XPBATTLE_WINNER_ROLE = env('XPBATTLE_WINNER_ROLE');
export const XPBATTLE_LOSER_ROLE = env('XPBATTLE_LOSER_ROLE');

// ═══════════════════════════════════════
// /embarrass — Per-command roles
// ═══════════════════════════════════════
export const EMBARRASS_ROLE_POOL = envList('EMBARRASS_ROLE_POOL');
export const EMBARRASS_ALLOWED_ROLES = envList('EMBARRASS_ALLOWED_ROLES');
export const EMBARRASS_IMMUNE_ROLES = envList('EMBARRASS_IMMUNE_ROLES');

// ═══════════════════════════════════════
// /massping
// ═══════════════════════════════════════
export const MASSPING_ALLOWED_ROLE = env('MASSPING_ALLOWED_ROLE');
export const MASSPING_TARGET_ID = env('MASSPING_TARGET_ID');

// ═══════════════════════════════════════
// /hell-ban — Per-command roles
// ═══════════════════════════════════════
export const HELL_ROLE_ID = env('HELL_ROLE_ID');
export const HELL_CHANNEL_ID = env('HELL_CHANNEL_ID');
export const HELLBAN_ALLOWED_ROLES = envList('HELLBAN_ALLOWED_ROLES');

// ═══════════════════════════════════════
// /hack
// ═══════════════════════════════════════
export const HACK_LOADING_EMOJI = env('HACK_LOADING_EMOJI');

// ═══════════════════════════════════════
// topic-poster-ai
// ═══════════════════════════════════════
export const GENERAL_CHANNEL_ID = env('GENERAL_CHANNEL_ID');

// ═══════════════════════════════════════
// /partnership — Opt-out system
// ═══════════════════════════════════════
export const PARTNERSHIP_CHANNEL_ID = env('PARTNERSHIP_CHANNEL_ID');
export const ROLE_NO_PARTNERSHIP = env('ROLE_NO_PARTNERSHIP');
export const ROLE_PARTNERSHIP_MEMBER = env('ROLE_PARTNERSHIP_MEMBER');

// ═══════════════════════════════════════
// /pending — Donation tracking
// ═══════════════════════════════════════
export const PENDING_LOG_CHANNEL_ID = env('PENDING_LOG_CHANNEL_ID');

// ═══════════════════════════════════════
// /partner — Partner channel system
// ═══════════════════════════════════════
export const PARTNER_CATEGORY_ID = env('PARTNER_CATEGORY_ID');
export const PARTNER_LOG_CHANNEL_ID = env('PARTNER_LOG_CHANNEL_ID');
export const ROLE_HEAD_PMAN = env('ROLE_HEAD_PMAN');
export const ROLE_QUARANTINED = env('ROLE_QUARANTINED');

// Partner embed button roles (comma-separated "label:emoji:role_id")
export const PARTNER_BUTTON_ROLES = envList('PARTNER_BUTTON_ROLES').map(entry => {
    const parts = entry.split(':');
    if (parts.length < 3) return null;
    return { label: parts[0].trim(), emoji: parts[1].trim(), id: parts[2].trim() };
}).filter(Boolean);

// Ping role choices for /partner (comma-separated "label:role_id")
export const PARTNER_PING_ROLE_CHOICES = envList('PARTNER_PING_ROLE_CHOICES').map(entry => {
    const [name, value] = entry.split(':');
    return { name: name?.trim(), value: value?.trim() };
}).filter(e => e.name && e.value);

// ═══════════════════════════════════════
// Dank Memer — Donation commands
// (gdono, mdono, hcdono, edono)
// ═══════════════════════════════════════
export const EVENT_DONATIONS_CHANNEL_ID = env('EVENT_DONATIONS_CHANNEL_ID');
export const MAFIA_MANAGER_ROLE_ID = env('MAFIA_MANAGER_ROLE_ID');
export const HC_MANAGER_ROLE_ID = env('HC_MANAGER_ROLE_ID');
export const GIVEAWAY_MANAGER_ROLE_ID = env('GIVEAWAY_MANAGER_ROLE_ID');
export const GIVEAWAY_DONATIONS_CHANNEL_ID = env('GIVEAWAY_DONATIONS_CHANNEL_ID');
export const EVENT_MANAGER_ROLE_ID = env('EVENT_MANAGER_ROLE_ID');

// ═══════════════════════════════════════
// Onboarding Pings
// ═══════════════════════════════════════
export const ROLES_CHANNEL_ID = env('ROLES_CHANNEL_ID');
export const TOURNEY_CHANNEL_ID = env('TOURNEY_CHANNEL_ID');
export const HC_ROLES_CHANNEL_ID = env('HC_ROLES_CHANNEL_ID');
export const VERIFIED_ROLE_ID = env('VERIFIED_ROLE_ID');

// ═══════════════════════════════════════
// /mentionrole — Ping choices
// ═══════════════════════════════════════
export const MENTIONROLE_PING_CHOICES = envList('MENTIONROLE_PING_CHOICES').map(entry => {
    const idx = entry.indexOf(':');
    if (idx === -1) return null;
    return { name: entry.slice(0, idx).trim(), value: entry.slice(idx + 1).trim() };
}).filter(Boolean);

// /set-status — uses HEAD_ADMIN_ROLE (defined above)
// /gifevent — uses ROLE_STAFF (defined above)
// /announce — uses ROLE_ADMIN (defined above)
