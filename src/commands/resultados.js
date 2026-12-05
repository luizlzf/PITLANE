
import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { publishSessionResults } from '../services/resultsPublisher.js';

const SESSION_CHOICES = [
    { name: 'Treino Livre 1', value: 'practice1' },
    { name: 'Treino Livre 2', value: 'practice2' },
    { name: 'Treino Livre 3', value: 'practice3' },
    { name: 'Corrida', value: 'race' },
    { name: 'Classificação', value: 'qualifying' },
    { name: 'Sprint', value: 'sprint' },
];

function addSessionOptions(subcommand) {
    return subcommand
        .addIntegerOption((option) =>
            option
                .setName('etapa')
                .setDescription('Número da etapa')
                .setRequired(true)
                .setMinValue(1)
                .setMaxValue(30))
        .addStringOption((option) =>
            option
                .setName('sessao')
                .setDescription('Sessão que deseja publicar')
                .setRequired(true)
                .addChoices(...SESSION_CHOICES));
}

export default {
    data: new SlashCommandBuilder()
        .setName('resultados')
        .setDescription('Consulta e publica resultados da Fórmula 1.')

        .addSubcommandGroup((group) =>
            group
                .setName('publicar')
                .setDescription('Publica resultados de sessões.')

                .addSubcommand((subcommand) =>
                    addSessionOptions(
                        subcommand
                            .setName('atual')
                            .setDescription('Publica resultados da temporada atual.')
                    )
                )

                .addSubcommand((subcommand) =>
                    addSessionOptions(
                        subcommand
                            .setName('historico')
                            .setDescription('Publica resultados de uma temporada anterior.')
                            .addIntegerOption((option) =>
                                option
                                    .setName('temporada')
                                    .setDescription('Ano da temporada')
                                    .setRequired(true)
                                    .setMinValue(2023)
                                    .setMaxValue(2100))
                    )
                )
        ),

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({
                content: 'Use este comando dentro do servidor.',
                ephemeral: true,
            });
        }

        if (!interaction.memberPermissions?.has(
            PermissionFlagsBits.Administrator
        )) {
            return interaction.reply({
                content: 'Você precisa ser administrador para publicar resultados.',
                ephemeral: true,
            });
        }

        const subcommand = interaction.options.getSubcommand();
        const season = subcommand === 'atual'
            ? new Date().getFullYear()
            : interaction.options.getInteger('temporada');

        const round = interaction.options.getInteger('etapa');
        const session = interaction.options.getString('sessao');

        await interaction.deferReply({ ephemeral: true });

        try {
            const result = await publishSessionResults(
                interaction.client,
                interaction.guildId,
                season,
                round,
                session,
                subcommand,
            );

            await interaction.editReply({
                content: [
                    '🏁 **Resultado publicado com sucesso!**',
                    `📅 Temporada: ${season}`,
                    `🏎️ GP: ${result.raceName}`,
                    `📊 Sessão: ${result.session}`,
                    `👥 Pilotos: ${result.drivers}`,
                ].join('\n'),
            });
        } catch (error) {
            console.error('[PITLANE F1] Erro nos resultados:', error);

            await interaction.editReply(
                `❌ Não foi possível publicar: ${error.message}`,
            );
        }
    },
};
