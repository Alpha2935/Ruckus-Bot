// Forces a command to be visible in guilds.
// Use this on every SlashCommandBuilder export.
export function forceVisible(builder) {
  // Show to everyone in guild UI
  builder.setDefaultMemberPermissions(null).setDMPermission(false);
  return builder;
}
