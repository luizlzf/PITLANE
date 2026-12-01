import { SlashCommandBuilder } from 'discord.js';

export default {
    data: new SlashCommandBuilder()
        .setName('ping')
        .setDescription('Verifica se o PITLANE F1 está online.'),

    async execute(interaction) {
        const latency = interaction.client.ws.ping;

        await interaction.reply({
            content: `🏁 PITLANE F1 está online!\nLatência: ${latency}ms`,
            ephemeral: true,
        });
    },
};
