// src/massping.js
import {
  SlashCommandBuilder,
  PermissionFlagsBits,
} from "discord.js";
import { MASSPING_ALLOWED_ROLE as ADMIN_ROLE_ID, MASSPING_TARGET_ID as TARGET_ID } from './config.js';

export const masspingCommand = new SlashCommandBuilder()
  .setName("massping")
  .setDescription("Pings a certain someone 10 times (Admins only).")
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild); // hide from non-admins

// Permission check helper
function isAdmin(interaction) {
  const member = interaction.member;
  if (!member) return false;
  if (member.permissions?.has(PermissionFlagsBits.ManageGuild)) return true;
  if (member.roles?.cache?.has(ADMIN_ROLE_ID)) return true;
  return false;
}

export async function handleMassping(interaction) {
  try {
    if (!interaction.isChatInputCommand() || interaction.commandName !== "massping") return;

    // Permission check
    if (!isAdmin(interaction)) {
      return interaction.reply({
        content: "❌ Only Admins or above can use this command.",
        ephemeral: true,
      });
    }

    // Immediately defer reply
    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.channel;
    if (!channel) {
      return interaction.editReply({
        content: "⚠️ Could not find this channel.",
      });
    }

    // Send 10 separate messages, 1 ping each
    const sentMessages = [];
    for (let i = 0; i < 10; i++) {
      const msg = await channel.send(`<@${TARGET_ID}>`);
      sentMessages.push(msg);

      // small 300ms delay between sends to avoid rate limit bursts
      await new Promise((res) => setTimeout(res, 250));
    }

    // Delete all those messages after 10 seconds
    setTimeout(() => {
      for (const msg of sentMessages) {
        msg.delete().catch(() => { });
      }
    }, 10_000);

    await interaction.editReply({
      content: `✅ Sent 10 pings to <@${TARGET_ID}> (auto-deletes in 10s).`,
    });
  } catch (err) {
    console.error("[massping] error:", err);
    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({
          content: "⚠️ Something went wrong executing this command.",
        });
      } else {
        await interaction.reply({
          content: "⚠️ Something went wrong executing this command.",
          ephemeral: true,
        });
      }
    } catch { }
  }
}
