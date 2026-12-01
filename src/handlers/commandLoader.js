import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { Collection } from 'discord.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export async function loadCommands(client) {
    const commandsPath = path.join(__dirname, '../commands');

    if (!fs.existsSync(commandsPath)) {
        fs.mkdirSync(commandsPath, { recursive: true });
    }

    const commandFiles = fs.readdirSync(commandsPath)
        .filter((file) => file.endsWith('.js'));

    client.commands = new Collection();

    for (const file of commandFiles) {
        const filePath = path.join(commandsPath, file);

        try {
            const commandModule = await import(
                pathToFileURL(filePath).href
            );

            const command = commandModule.default;

            if (!command?.data || !command?.execute) {
                console.warn(`[PITLANE F1] Comando inválido: ${file}`);
                continue;
            }

            client.commands.set(command.data.name, command);

            console.log(`[PITLANE F1] Comando carregado: ${command.data.name}`);
        } catch (error) {
            console.error(`[PITLANE F1] Erro ao carregar ${file}:`, error);
        }
    }

    console.log(`[PITLANE F1] ${client.commands.size} comando(s) carregado(s).`);

    return client.commands;
}
