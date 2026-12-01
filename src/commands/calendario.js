import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { publishCalendar } from '../services/calendarPublisher.js';

export default {
    data: new SlashCommandBuilder()
        .setName('calendario')
        .setDescription('Gerenciamento do calendário da Fórmula 1.')
        .addSubcommand((subcommand) =>
            subcommand
                .setName('atualizar')
                .setDescription('Publica ou atualiza o calendário da temporada.')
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
            await publishCalendar(
                interaction.client,
                interaction.guildId,
            );

            await interaction.editReply(
                '🏁 Calendário da Fórmula 1 publicado ou atualizado com sucesso!'
            );
        } catch (error) {
            console.error('[PITLANE F1] Erro no calendário:', error);

            await interaction.editReply(
                'Não foi possível atualizar o calendário. Verifique os logs do bot.'
            );
        }
    },
};
