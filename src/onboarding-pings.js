// src/onboarding-pings.js
// Onboarding Pings + Verification Pings
// ESM module for discord.js v14

/*
BEHAVIOR:
1. On member join:
   - Send message in ROLES_CHANNEL_ID pinging them about partnership opt-out.
   - Delete after 60 seconds.

2. On member getting VERIFIED_ROLE_ID (not before):
   - Send message in TOURNEY_CHANNEL_ID, delete after 20s.
   - Send message in HC_ROLES_CHANNEL_ID, delete after ~2-3s.
*/

import {
  ROLES_CHANNEL_ID, TOURNEY_CHANNEL_ID,
  HC_ROLES_CHANNEL_ID, VERIFIED_ROLE_ID,
} from './config.js';

/**
 * Safely send a message to a channel, then schedule its deletion after deleteMs.
 * - We refetch the message before deleting to avoid stale reference issues.
 * - We also log if deletion fails, so we can spot missing perms.
 */
async function safeTimedMessage(channel, payload, deleteMs) {
  if (!channel) return;
  if (!channel.send) return;

  let sentMsg = null;

  try {
    sentMsg = await channel.send(payload);
  } catch (err) {
    console.error('[onboarding] Failed to send timed message:', err);
    return;
  }

  // If deleteMs <= 0, do not schedule deletion
  if (!sentMsg || !(deleteMs > 0)) return;

  setTimeout(async () => {
    try {
      // Re-fetch to ensure it's still there and we have full message object
      let freshMsg = sentMsg;
      if (!freshMsg?.deletable) {
        try {
          freshMsg = await channel.messages.fetch(sentMsg.id).catch(() => null);
        } catch {
          freshMsg = null;
        }
      }

      if (!freshMsg) {
        // already gone or couldn't refetch
        return;
      }

      if (!freshMsg.deletable) {
        console.warn(
          `[onboarding] Message ${freshMsg.id} in #${channel.id} not deletable. ` +
          `Bot likely lacks Manage Messages / proper role position.`
        );
        return;
      }

      await freshMsg.delete().catch((err) => {
        console.warn(
          `[onboarding] Failed to delete message ${freshMsg.id} in #${channel.id}:`,
          err?.message || err
        );
      });
    } catch (err) {
      console.warn(
        `[onboarding] Error during timed delete in #${channel?.id}:`,
        err?.message || err
      );
    }
  }, deleteMs);
}

/**
 * Handle a brand new guild member joining.
 * We ping them in ROLES_CHANNEL_ID right away, even if not verified.
 */
export async function handleGuildMemberAdd(member) {
  try {
    if (!member || !member.guild || member.user?.bot) return;

    const channel =
      member.client.channels.cache.get(ROLES_CHANNEL_ID) ||
      await member.client.channels.fetch(ROLES_CHANNEL_ID).catch(() => null);

    if (!channel) {
      console.warn(`[onboarding] roles channel ${ROLES_CHANNEL_ID} not found`);
      return;
    }

    // Message for brand new joinee (even before verify)
    const content = `<@${member.id}> Do you find repetitive Partnership pings annoying? Click above to opt out ⤴️`;

    // Send and auto-delete after 60 seconds (60000 ms)
    await safeTimedMessage(channel, { content }, 60_000);
  } catch (err) {
    console.error('[onboarding] handleGuildMemberAdd error:', err);
  }
}

/**
 * Detect when a member becomes verified (gains VERIFIED_ROLE_ID).
 * This fires on ANY role update, so we diff old/new roles.
 */
export async function handleGuildMemberUpdate(oldMember, newMember) {
  try {
    // ignore bots
    if (!newMember || !newMember.guild || newMember.user?.bot) return;

    // Only care about gaining the verification role in THIS update
    const hadBefore = oldMember.roles?.cache?.has(VERIFIED_ROLE_ID);
    const hasAfter = newMember.roles?.cache?.has(VERIFIED_ROLE_ID);

    // If they already had it before or still don't have it, ignore
    if (hadBefore || !hasAfter) return;

    // They just got VERIFIED_ROLE_ID for the first time.
    // We now ping them in 20b-tourney and hc-roles.

    // 20b-tourney channel message (delete after 20s)
    {
      const tourneyChannel =
        newMember.client.channels.cache.get(TOURNEY_CHANNEL_ID) ||
        await newMember.client.channels.fetch(TOURNEY_CHANNEL_ID).catch(() => null);

      if (!tourneyChannel) {
        console.warn(`[onboarding] tourney channel ${TOURNEY_CHANNEL_ID} not found`);
      } else {
        const tourneyMsg = `<@${newMember.id}> Join 20B DANK / 23M HCG tourney above.`;
        await safeTimedMessage(tourneyChannel, { content: tourneyMsg }, 20_000);
      }
    }

    // hc-roles channel (just ping + delete after ~2-3s)
    {
      const hcRolesChannel =
        newMember.client.channels.cache.get(HC_ROLES_CHANNEL_ID) ||
        await newMember.client.channels.fetch(HC_ROLES_CHANNEL_ID).catch(() => null);

      if (!hcRolesChannel) {
        console.warn(`[onboarding] hc-roles channel ${HC_ROLES_CHANNEL_ID} not found`);
      } else {
        const hcMsg = `<@${newMember.id}>`;
        // delete after ~2-3 seconds → ~2500 ms
        await safeTimedMessage(hcRolesChannel, { content: hcMsg }, 2500);
      }
    }
  } catch (err) {
    console.error('[onboarding] handleGuildMemberUpdate error:', err);
  }
}
