// A super-safe "acknowledge the interaction" helper.
// Always call at the TOP of your command handlers.
export async function safeAck(interaction, msg = 'Working...') {
  try {
    if (!interaction.inGuild()) {
      // Not in a guild — we must reply right away.
      await interaction.reply({ content: 'This command can only be used in a server.', ephemeral: true }).catch(() => {});
      return { ok: false, reason: 'no_guild' };
    }

    if (interaction.deferred || interaction.replied) {
      return { ok: true, mode: interaction.deferred ? 'deferred' : 'replied' };
    }

    // Prefer defer (ephemeral)
    await interaction.deferReply({ ephemeral: true });
    return { ok: true, mode: 'deferred' };
  } catch {
    // If defer failed, try a direct ephemeral reply
    try {
      await interaction.reply({ content: msg, ephemeral: true });
      return { ok: true, mode: 'replied' };
    } catch {
      // As a last resort, try editing the (possibly auto-created) original
      try {
        await interaction.editReply({ content: msg });
        return { ok: true, mode: 'edited' };
      } catch {
        return { ok: false, reason: 'ack_failed' };
      }
    }
  }
}
