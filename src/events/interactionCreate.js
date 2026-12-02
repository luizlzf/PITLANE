
export default {
    name: 'interactionCreate',

    async execute(interaction, client) {
        try {
            // Comandos de barra
            if (interaction.isChatInputCommand()) {
                const command = client.commands.get(
                    interaction.commandName,
                );

                if (!command) {
                    return interaction.reply({
                        content: 'Esse comando não foi encontrado.',
                        ephemeral: true,
                    });
                }

                return await command.execute(interaction, client);
            }

            // Botões, menus de seleção e formulários
            if (
                interaction.isButton()
                || interaction.isStringSelectMenu()
                || interaction.isUserSelectMenu()
                || interaction.isRoleSelectMenu()
                || interaction.isModalSubmit()
            ) {
                const [commandName] = interaction.customId.split(':');
                const command = client.commands.get(commandName);

                if (!command?.handleComponent) return;

                return await command.handleComponent(
                    interaction,
                    client,
                );
            }
        } catch (error) {
            console.error(
                '[PITLANE F1] Erro ao processar interação:',
                error,
            );

            const response = {
                content: 'Ocorreu um erro ao executar essa interação.',
                ephemeral: true,
            };

            if (interaction.replied || interaction.deferred) {
                await interaction.followUp(response).catch(() => {});
            } else if (interaction.isRepliable()) {
                await interaction.reply(response).catch(() => {});
            }
        }
    },
};
