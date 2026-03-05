// src/index.js
import 'dotenv/config';
import { Client, GatewayIntentBits, Partials, Collection } from 'discord.js';

// Command handlers (make sure these files exist in src/)
import { handleMentionRole } from './mentionrole.js';
import { handleShut } from './shut.js';
import { handleXpBattle } from './xpbattle.js';
import { handleBully, onMessageCreate as onBullyMessage } from './bully.js';
import { handleSay } from './say.js';
import { handleComplimentChain, onComplimentMessage } from './compliment-chain.js';
import { handleGifFight } from './giffight.js';
import { handleExpose } from './expose.js';
import { handleEmbarrass } from './embarrass.js';
import { handleLastSeen, onMessageSeen } from './last-seen.js';
import { handleHack } from './hack.js';
import { handleHellBan } from './hellban.js';
import { handlePending } from './pending.js';
import { startTopicLoop } from './topic-poster-ai.js';
import { handleSnipe, onMessageDelete } from './snipe.js';
import { handleGifEvent } from './gifevent.js';
import { handleEdono } from './edono.js';
import { handleGdono } from './gdono.js';
import { handleMdono } from './mdono.js';
import { handleHcdono } from './hcdono.js';
import { masspingCommand, handleMassping } from './massping.js';

// Partnership system
import {
  handlePartnershipSlash,
  handlePartnershipComponent,
} from './partnership-optout.js';

// Partner channel system
import {
  handlePartnerSlash,
  handlePartnerComponent,
  onPartnerMessage,
  rescheduleAllDeletions,
} from './partner.js';



// Onboarding ping system (NEW)
import {
  handleGuildMemberAdd,
  handleGuildMemberUpdate,
} from './onboarding-pings.js';

// Announce (NEW)
import { handleAnnounce } from './announce.js';

// optional logger
import { logCommand } from './logger.js';

// Profile / presence
import { initPresence } from './presence.js';
import { handleSetStatus } from './set-status.js';
import { handleAbout } from './about.js';

const TOKEN = process.env.TOKEN;
if (!TOKEN) throw new Error('❌ Missing TOKEN in .env (root of project).');

// ---------- Discord Client ----------
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers, // needed for role updates + joins
  ],
  partials: [Partials.Channel, Partials.Message],
});

client.commands = new Collection();

// ---------- Global error logging ----------
process.on('unhandledRejection', (reason) => {
  console.error('🟥 [unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('🟥 [uncaughtException]', err);
});

// ---------- Ready ----------
client.once('ready', () => {
  console.log(`✅ Logged in as ${client.user.tag}`);
  startTopicLoop(client);
  initPresence(client);
  rescheduleAllDeletions(client); // Re-arm partner channel auto-delete timers
});

// ---------- Helper: run slash handlers safely ----------
async function runSlashSafely(interaction, handlerFn) {
  // auto defer in 2s if handlerFn itself didn't already reply/defer
  const autoDefer = setTimeout(async () => {
    try {
      if (!interaction.deferred && !interaction.replied) {
        await interaction.deferReply({ ephemeral: true });
      }
    } catch {
      // ignore
    }
  }, 2000);

  try {
    await handlerFn(interaction);
  } catch (err) {
    console.error(`⚠️ Error in /${interaction.commandName}:`, err);
    try {
      if (interaction.deferred && !interaction.replied) {
        await interaction.editReply({ content: '⚠️ Something went wrong.' });
      } else if (!interaction.deferred && !interaction.replied) {
        await interaction.reply({ content: '⚠️ Something went wrong.', ephemeral: true });
      } else {
        await interaction.followUp({ content: '⚠️ Something went wrong.', ephemeral: true });
      }
    } catch { }
  } finally {
    clearTimeout(autoDefer);
  }
}

// ---------- Unified interaction handler ----------
client.on('interactionCreate', async (interaction) => {
  try {
    // 1. Handle BUTTONS / SELECT MENUS first (component interactions)
    if (
      (interaction.isButton && interaction.isButton()) ||
      (interaction.isStringSelectMenu && interaction.isStringSelectMenu())
    ) {
      const id = interaction.customId || '';



      // Partnership opt-out button
      if (id.startsWith('partnership:')) {
        await handlePartnershipComponent(interaction);
        return;
      }

      // Partner channel role-toggle buttons
      if (id.startsWith('partner:')) {
        await handlePartnerComponent(interaction);
        return;
      }
    }

    // 2. Slash commands below
    if (!interaction.isChatInputCommand()) return;

    // optional: log commands centrally
    try {
      logCommand?.(interaction);
    } catch { }

    switch (interaction.commandName) {
      case 'mentionrole':
        return runSlashSafely(interaction, handleMentionRole);
      case 'shut':
        return runSlashSafely(interaction, handleShut);
      case 'xpbattle':
        return runSlashSafely(interaction, handleXpBattle);
      case 'bully':
        return runSlashSafely(interaction, handleBully);
      case 'say':
        return runSlashSafely(interaction, handleSay);
      case 'compliment-chain':
        return runSlashSafely(interaction, handleComplimentChain);
      case 'giffight':
        return runSlashSafely(interaction, handleGifFight);
      case 'expose':
        return runSlashSafely(interaction, handleExpose);
      case 'embarrass':
        return runSlashSafely(interaction, handleEmbarrass);
      case 'last-seen':
        return runSlashSafely(interaction, handleLastSeen);
      case 'hack':
        return runSlashSafely(interaction, handleHack);
      case 'hell-ban':
        return runSlashSafely(interaction, handleHellBan);
      case 'pending':
        return runSlashSafely(interaction, handlePending);
      case 'set-status':
        return runSlashSafely(interaction, handleSetStatus);
      case 'about':
        return runSlashSafely(interaction, handleAbout);
      case 'snipe':
        return runSlashSafely(interaction, handleSnipe);
      case 'gifevent':
        return runSlashSafely(interaction, handleGifEvent);
      case 'edono':
        return runSlashSafely(interaction, handleEdono);
      case 'mdono':
        return runSlashSafely(interaction, handleMdono);
      case 'gdono':
        return runSlashSafely(interaction, handleGdono);
      case 'hcdono':
        return runSlashSafely(interaction, handleHcdono);
      case 'massping':
        return runSlashSafely(interaction, handleMassping);

      // Partnership command (/partnership setup)
      case 'partnership':
        return runSlashSafely(interaction, handlePartnershipSlash);



      // NEW: /announce
      case 'announce':
        return runSlashSafely(interaction, handleAnnounce);

      // Partner channel
      case 'partner':
        return runSlashSafely(interaction, handlePartnerSlash);

      default:
        return;
    }
  } catch (err) {
    console.error('interactionCreate error:', err);
    try {
      if (typeof interaction.isRepliable === 'function' && interaction.isRepliable()) {
        await interaction.reply({ content: '⚠️ Unexpected error.', ephemeral: true });
      }
    } catch { }
  }
});

// ---------- Message hooks for commands that monitor messages ----------
client.on('messageCreate', async (message) => {
  try { await onBullyMessage?.(message); } catch { }
  try { await onComplimentMessage?.(message); } catch { }
  try { await onMessageSeen?.(message); } catch { }
  try { await onPartnerMessage?.(message); } catch { }
});

client.on('messageDelete', (message) => {
  try {
    onMessageDelete?.(message);
  } catch (err) {
    console.error('Error caching deleted message:', err);
  }
});

// ---------- NEW: guildMemberAdd / guildMemberUpdate hooks ----------
client.on('guildMemberAdd', async (member) => {
  try {
    await handleGuildMemberAdd(member);
  } catch (err) {
    console.error('guildMemberAdd handler error:', err);
  }
});

client.on('guildMemberUpdate', async (oldMember, newMember) => {
  try {
    await handleGuildMemberUpdate(oldMember, newMember);
  } catch (err) {
    console.error('guildMemberUpdate handler error:', err);
  }
});

// ---------- Login ----------
client.login(TOKEN);
