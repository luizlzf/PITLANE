import { SlashCommandBuilder, EmbedBuilder } from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('formula1')
        .setDescription('Central de informações da Fórmula 1.'),

    async execute(interaction) {
        const embed = new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle('🏁 PITLANE F1')
            .setDescription(
                'Bem-vindo à central de informações da Fórmula 1!'
            )
            .addFields(
                {
                    name: '📰 Notícias',
                    value: 'Atualizações do mundo da Fórmula 1.',
                    inline: true,
                },
                {
                    name: '🏎️ Corridas',
                    value: 'Calendário e resultados dos GPs.',
                    inline: true,
                },
                {
                    name: '🏟️ Autódromos',
                    value: 'História, características e recordes.',
                    inline: true,
                },
            )
            .setFooter({
                text: 'PITLANE F1 • Motorsport Information System',
            });

        await interaction.reply({
            embeds: [embed],
            ephemeral: true,
        });
    },
};
