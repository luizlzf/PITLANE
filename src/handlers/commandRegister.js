import { REST, Routes } from 'discord.js';

export async function registerCommands(client) {
    const token = process.env.DISCORD_TOKEN;
    const clientId = process.env.CLIENT_ID;

    if (!token || !clientId) {
        throw new Error('DISCORD_TOKEN ou CLIENT_ID não configurado.');
    }

    const commands = client.commands.map((command) =>
        command.data.toJSON()
    );

    const rest = new REST({ version: '10' }).setToken(token);

    try {
        console.log('[PITLANE F1] Registrando comandos...');

        await rest.put(
            Routes.applicationCommands(clientId),
            { body: commands },
        );

        console.log(
            `[PITLANE F1] ${commands.length} comando(s) registrado(s).`
        );
    } catch (error) {
        console.error('[PITLANE F1] Erro ao registrar comandos:', error);
        throw error;
    }
}
