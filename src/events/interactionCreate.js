export default {
    name: 'interactionCreate',

    async execute(interaction, client) {
        if (!interaction.isChatInputCommand()) return;

        const command = client.commands.get(interaction.commandName);

        if (!command) {
            return interaction.reply({
                content: 'Esse comando não foi encontrado.',
                ephemeral: true,
            });
        }

        try {
            await command.execute(interaction, client);
        } catch (error) {
            console.error(
                `[PITLANE F1] Erro no comando ${interaction.commandName}:`,
                error,
            );

            const response = {
                content: 'Ocorreu um erro ao executar esse comando.',
                ephemeral: true,
            };

            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(response);
            } else {
                await interaction.reply(response);
            }
        }
    },
};
