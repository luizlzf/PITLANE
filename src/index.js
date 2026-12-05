
import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';
import { startCircuitDataScheduler } from './services/circuitDataScheduler.js';
import { loadEvents } from './handlers/eventLoader.js';
import { loadCommands } from './handlers/commandLoader.js';
import { registerCommands } from './handlers/commandRegister.js';
import { initDatabase } from './database/init.js';
import { startSessionAlerts } from './services/sessionAlerts.js';
import { startNewsScheduler } from './services/newsScheduler.js';
import { startTransmissionsScheduler } from './services/transmissionsScheduler.js';
import { startAutomaticResultsScheduler } from './services/automaticResultsScheduler.js';
import { loadGuildInvites } from './services/inviteTracker.js';

const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
    console.error('[PITLANE F1] Token não configurado.');
    process.exit(1);
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
    ],
});

client.on('error', (error) => {
    console.error('[PITLANE F1] Erro:', error);
});

process.on('unhandledRejection', (error) => {
    console.error('[PITLANE F1] Erro não tratado:', error);
});

try {
    await initDatabase();

    await loadEvents(client);
    await loadCommands(client);
    await registerCommands(client);

    client.once('clientReady', async () => {
        await loadGuildInvites(client);

        startSessionAlerts(client);
        startNewsScheduler(client);
        startCircuitDataScheduler();
        startTransmissionsScheduler(client);
        startAutomaticResultsScheduler(client);
    });

    await client.login(TOKEN);
} catch (error) {
    console.error('[PITLANE F1] Falha na inicialização:', error);
    process.exit(1);
}
