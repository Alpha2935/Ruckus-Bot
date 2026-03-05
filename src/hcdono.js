// src/hcdono.js — Dank Memer: Handcricket donation ping
import { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } from 'discord.js';
import { logCommand } from './logger.js';
import { safeAck } from './interaction-utils.js';
import { HC_MANAGER_ROLE_ID, EVENT_DONATIONS_CHANNEL_ID } from './config.js';

export const hcdonoSlash = new SlashCommandBuilder()
    .setName('hcdono')
    .setDescription('Notify HC Managers about a donation for the Handcricket event.')
    .addStringOption(o => o.setName('prize').setDescription('Prize (e.g., 100m, 1b, 1x Item Name)').setRequired(true))
    .addStringOption(o => o.setName('message').setDescription('Optional note').setRequired(false))
    .addStringOption(o => o.setName('requirement').setDescription('Optional requirement/condition').setRequired(false))
    .setDefaultMemberPermissions(null)
    .setDMPermission(false);

export async function handleHcdono(interaction) {
    const ack = await safeAck(interaction, 'Posting your Handcricket donation...');
    if (!ack.ok) return;

    try {
        const guild = interaction.guild;
        const user = interaction.user;

        const prize = interaction.options.getString('prize', true).trim();
        const userMessage = (interaction.options.getString('message') || '').trim();
        const requirement = (interaction.options.getString('requirement') || '').trim();

        if (!prize) {
            await interaction.editReply('Prize is required.');
            return;
        }

        const me = await guild.members.fetchMe();
        const ch = await guild.channels.fetch(EVENT_DONATIONS_CHANNEL_ID).catch(() => null);
        const isText = ch && (typeof ch.isTextBased === 'function' ? ch.isTextBased() : ch.isTextBased);

        if (!isText) {
            await interaction.editReply('Could not find the event donations channel (or it is not text-based).');
            return;
        }

        const perms = ch.permissionsFor(me);
        if (!perms?.has(PermissionFlagsBits.ViewChannel)) {
            await interaction.editReply('I cannot view the event donations channel.');
            return;
        }
        if (!perms?.has(PermissionFlagsBits.SendMessages)) {
            await interaction.editReply('I cannot send messages in the event donations channel.');
            return;
        }

        const plain = `<@&${HC_MANAGER_ROLE_ID}>, <@${user.id}> wants to donate for Handcricket`;

        const embed = new EmbedBuilder()
            .setTitle('🎁 Handcricket Donation')
            .setColor(0x2ECC71)
            .addFields(
                { name: 'Event', value: 'Handcricket', inline: false },
                { name: 'Prize', value: prize, inline: false },
            )
            .setFooter({ text: `Requested by ${user.tag}` })
            .setTimestamp();

        if (userMessage) embed.addFields({ name: 'Message', value: userMessage });
        if (requirement) embed.addFields({ name: 'Requirement', value: requirement });

        await ch.send({ content: plain, allowedMentions: { roles: [HC_MANAGER_ROLE_ID], users: [user.id] } });
        await ch.send({ embeds: [embed] });

        await interaction.editReply(`Your Handcricket donation has been posted in <#${EVENT_DONATIONS_CHANNEL_ID}>.`);

        try {
            await logCommand?.(interaction, {
                context: 'hcdono',
                eventName: 'Handcricket',
                prize,
                hasMessage: Boolean(userMessage),
                hasRequirement: Boolean(requirement),
            });
        } catch { }
    } catch (e) {
        console.error('handleHcdono error:', e);
        await interaction.editReply('Something went wrong posting the Handcricket donation.');
    }
}
