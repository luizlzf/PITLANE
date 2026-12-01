
import 'dotenv/config';
import { Client, GatewayIntentBits } from 'discord.js';
import { loadEvents } from './handlers/eventLoader.js';
import { loadCommands } from './handlers/commandLoader.js';

const TOKEN = process.env.DISCORD_TOKEN;

if (!TOKEN) {
    console.error('[PITLANE F1] Token não configurado.');
    process.exit(1);
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
    ],
});

client.on('error', (error) => {
    console.error('[PITLANE F1] Erro:', error);
});

process.on('unhandledRejection', (error) => {
    console.error('[PITLANE F1] Erro não tratado:', error);
});

await loadEvents(client);
await loadCommands(client);

client.login(TOKEN);
