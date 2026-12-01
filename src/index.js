import 'dotenv/config';
import {
    Client,
    GatewayIntentBits,
} from 'discord.js';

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

client.once('ready', () => {
    console.log('================================');
    console.log('        PITLANE F1 ONLINE');
    console.log('================================');
    console.log(`Bot: ${client.user.tag}`);
    console.log(`ID: ${client.user.id}`);
    console.log(`Servidores: ${client.guilds.cache.size}`);
    console.log('Conexão estabelecida com sucesso!');
});

client.on('error', (error) => {
    console.error('[PITLANE F1] Erro:', error);
});

process.on('unhandledRejection', (error) => {
    console.error('[PITLANE F1] Erro não tratado:', error);
});

client.login(TOKEN);
                
