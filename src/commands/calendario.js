
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { publishCalendar } from '../services/calendarPublisher.js';
import { syncRaceEvents } from '../services/eventManager.js';

export default {
    data: new SlashCommandBuilder()
        .setName('calendario')
        .setDescription('Gerenciamento do calendário da Fórmula 1.')
        .addSubcommand((subcommand) =>
            subcommand
                .setName('atualizar')
                .setDescription('Atualiza o calendário e os eventos dos GPs.')
        ),

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({
                content: 'Use este comando dentro do servidor.',
                ephemeral: true,
            });
        }

        if (!interaction.memberPermissions.has(
            PermissionFlagsBits.Administrator
        )) {
            return interaction.reply({
                content: 'Você precisa ser administrador para atualizar o calendário.',
                ephemeral: true,
            });
        }

        await interaction.deferReply({ ephemeral: true });

        try {
            // Atualiza as mensagens do calendário.
            await publishCalendar(
                interaction.client,
                interaction.guildId,
            );

            // Cria ou atualiza os eventos oficiais dos GPs.
            const eventResult = await syncRaceEvents(
                interaction.guild,
            );

            await interaction.editReply({
                content: [
                    '🏁 **PITLANE F1 — Atualização concluída!**',
                    '',
                    '📅 Calendário publicado ou atualizado.',
                    `🏎️ GPs futuros encontrados: ${eventResult.total}`,
                    `🆕 Eventos criados: ${eventResult.created}`,
                    `🔄 Eventos atualizados: ${eventResult.updated}`,
                ].join('\n'),
            });
        } catch (error) {
            console.error(
                '[PITLANE F1] Erro no calendário:',
                error,
            );

            await interaction.editReply(
                `❌ Não foi possível concluir a atualização: ${error.message}`,
            );
        }
    },
};
