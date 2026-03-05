// src/deploy-commands.js
import 'dotenv/config';
import { REST, Routes } from 'discord.js';

import { mentionRoleSlash } from './mentionrole.js';
import { shutSlash } from './shut.js';
import { xpBattleSlash } from './xpbattle.js';
import { bullySlash } from './bully.js';
import { saySlash } from './say.js';
import { complimentChainSlash } from './compliment-chain.js';
import { giffightSlash } from './giffight.js';
import { exposeSlash } from './expose.js';
import { embarrassSlash } from './embarrass.js';
import { lastSeenSlash } from './last-seen.js';
import { hackSlash } from './hack.js';
import { hellbanSlash } from './hellban.js';
import { edonoSlash } from './edono.js';
import { mdonoSlash } from './mdono.js';
import { gdonoSlash } from './gdono.js';
import { hcdonoSlash } from './hcdono.js';
import { pendingSlash } from './pending.js';
import { setStatusCommand } from './set-status.js';
import { aboutCommand } from './about.js';
import { snipeSlash } from './snipe.js';
import { gifeventSlash } from './gifevent.js';
import { masspingCommand } from './massping.js';



// Partnership
import { partnershipCommand } from './partnership-optout.js';

// Partner channel
import { partnerSlash } from './partner.js';

// Announce (NEW)
import { announceSlash } from './announce.js';

const { TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!TOKEN) throw new Error('❌ Missing TOKEN');
if (!CLIENT_ID) throw new Error('❌ Missing CLIENT_ID');

const rest = new REST({ version: '10' }).setToken(TOKEN);

// all slash builders that should be registered
const builders = [
  mentionRoleSlash,
  shutSlash,
  xpBattleSlash,
  bullySlash,
  saySlash,
  complimentChainSlash,
  giffightSlash,
  exposeSlash,
  embarrassSlash,
  lastSeenSlash,
  hackSlash,
  hellbanSlash,
  edonoSlash,
  mdonoSlash,
  gdonoSlash,
  hcdonoSlash,
  pendingSlash,
  setStatusCommand,
  aboutCommand,
  snipeSlash,
  gifeventSlash,

  partnershipCommand,
  masspingCommand,
  announceSlash, // ⬅ added
  partnerSlash,  // ⬅ /partner channel
].filter(Boolean);

// Normalize each command to make sure we meet Discord's install/context rules
function normalize(builder) {
  const j = builder.toJSON();

  // Clean up default_member_permissions if it's null/0 so Discord doesn't whine
  if (
    j.default_member_permissions === null ||
    j.default_member_permissions === 0 ||
    j.default_member_permissions === '0'
  ) {
    delete j.default_member_permissions;
  }

  // Force guild context (no DMs) unless already set
  if (!Array.isArray(j.integration_types) || j.integration_types.length === 0) {
    // 0 = GUILD_INSTALL
    j.integration_types = [0];
  }
  if (!Array.isArray(j.contexts) || j.contexts.length === 0) {
    // 0 = GUILD context
    j.contexts = [0];
  }

  return j;
}

const commands = builders.map(normalize);

(async () => {
  try {
    if (GUILD_ID) {
      console.log(`📡 Deploying ${commands.length} commands to guild ${GUILD_ID}...`);
      await rest.put(
        Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
        { body: commands },
      );
      console.log('✅ Guild commands deployed.');
    } else {
      console.log(`🌍 Deploying ${commands.length} global commands...`);
      await rest.put(
        Routes.applicationCommands(CLIENT_ID),
        { body: commands },
      );
      console.log('✅ Global commands deployed.');
    }

    // Fetch back & print what Discord stored (sanity check)
    const route = GUILD_ID
      ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
      : Routes.applicationCommands(CLIENT_ID);

    const live = await rest.get(route);
    console.table(live.map(c => ({
      name: c.name,
      dmp: c.dm_permission ?? false,
      dmp_raw: c.dm_permission,
      dmp_set: 'dm_permission' in c,
      dmp_note: 'expect false',
      dmp_ok: c.dm_permission === false || c.dm_permission === undefined,
      perms: c.default_member_permissions ?? '(omitted)',
      contexts: JSON.stringify(c.contexts ?? []),
      integ: JSON.stringify(c.integration_types ?? []),
    })));
  } catch (err) {
    console.error('❌ Failed to deploy:', err);
    process.exitCode = 1;
  }
})();
