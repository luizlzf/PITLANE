import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { publishSeasonCircuits } from '../services/circuitsPublisher.js';

export default {
    data: new SlashCommandBuilder()
        .setName('autodromos')
        .setDescription('Gerencia os autódromos da Fórmula 1.')
        .addSubcommand((subcommand) =>
            subcommand
                .setName('publicar')
                .setDescription('Publica os autódromos da temporada.')
                .addIntegerOption((option) =>
                    option
                        .setName('temporada')
                        .setDescription('Ano da temporada.')
                        .setMinValue(1950)
                        .setMaxValue(2100)
                        .setRequired(false),
                ),
        )
        .setDefaultMemberPermissions(
            PermissionFlagsBits.Administrator,
        ),

    async execute(interaction) {
        await interaction.deferReply({ ephemeral: true });

        try {
            const season = interaction.options.getInteger(
                'temporada',
            ) ?? new Date().getFullYear();

            const total = await publishSeasonCircuits(
                interaction.client,
                interaction.guildId,
                season,
            );

            await interaction.editReply(
                `🏁 ${total} autódromo(s) publicados com sucesso na temporada ${season}!`,
            );
        } catch (error) {
            console.error(
                '[PITLANE F1] Erro ao publicar autódromos:',
                error,
            );

            await interaction.editReply(
                '❌ Não foi possível publicar os autódromos. Verifique a configuração do canal e os logs.',
            );
        }
    },
};
