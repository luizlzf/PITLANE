import {
    SlashCommandBuilder,
    PermissionFlagsBits,
} from 'discord.js';

import { publishLatestNews } from '../services/newsPublisher.js';

export default {
    data: new SlashCommandBuilder()
        .setName('noticias')
        .setDescription('Gerencia as notícias da Fórmula 1.')

        .addSubcommand((subcommand) =>
            subcommand
                .setName('publicar')
                .setDescription('Busca e publica notícias recentes.')
                .addIntegerOption((option) =>
                    option
                        .setName('quantidade')
                        .setDescription('Quantidade de notícias (1 a 10)')
                        .setRequired(false)
                        .setMinValue(1)
                        .setMaxValue(10))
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
                content: 'Você precisa ser administrador para publicar notícias.',
                ephemeral: true,
            });
        }

        const limit =
            interaction.options.getInteger('quantidade') ?? 5;

        await interaction.deferReply({ ephemeral: true });

        try {
            const result = await publishLatestNews(
                interaction.client,
                interaction.guildId,
                limit,
            );

            await interaction.editReply({
                content: [
                    '📰 **Busca de notícias concluída!**',
                    `🔎 Encontradas: ${result.found}`,
                    `✅ Publicadas: ${result.published}`,
                    `⏭️ Ignoradas ou repetidas: ${result.skipped}`,
                ].join('\n'),
            });
        } catch (error) {
            console.error(
                '[PITLANE F1] Erro nas notícias:',
                error,
            );

            await interaction.editReply(
                `❌ Não foi possível publicar notícias: ${error.message}`,
            );
        }
    },
};
