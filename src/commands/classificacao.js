import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { publishStandings } from '../services/standingsPublisher.js';

export default {
    data: new SlashCommandBuilder()
        .setName('classificacao')
        .setDescription('Publica as classificações da Fórmula 1.')

        .addSubcommand((subcommand) =>
            subcommand
                .setName('publicar')
                .setDescription('Publica pilotos e construtores.')
                .addIntegerOption((option) =>
                    option
                        .setName('temporada')
                        .setDescription('Ano da temporada')
                        .setRequired(true)
                        .setMinValue(1950)
                        .setMaxValue(2100))
                .addIntegerOption((option) =>
                    option
                        .setName('etapa')
                        .setDescription('Etapa específica (opcional)')
                        .setRequired(false)
                        .setMinValue(1)
                        .setMaxValue(30))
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
                content: 'Você precisa ser administrador para publicar classificações.',
                ephemeral: true,
            });
        }

        const season = interaction.options.getInteger('temporada');
        const round = interaction.options.getInteger('etapa');

        await interaction.deferReply({ ephemeral: true });

        try {
            const result = await publishStandings(
                interaction.client,
                interaction.guildId,
                season,
                round,
            );

            await interaction.editReply({
                content: [
                    '🏁 **Classificações publicadas com sucesso!**',
                    `📅 Temporada: ${result.season}`,
                    `🏎️ Etapa: ${result.round}`,
                    `👤 Pilotos: ${result.drivers}`,
                    `🏆 Construtores: ${result.constructors}`,
                ].join('\n'),
            });
        } catch (error) {
            console.error(
                '[PITLANE F1] Erro na classificação:',
                error,
            );

            await interaction.editReply(
                `❌ Não foi possível publicar: ${error.message}`,
            );
        }
    },
};
