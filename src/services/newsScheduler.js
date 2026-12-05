
import { query } from '../database/database.js';
import { publishLatestNews } from './newsPublisher.js';

const CHECK_INTERVAL = 5 * 60 * 1000;
const NEWS_LIMIT = 5;

let checking = false;

export async function checkAutomaticNews(client) {
    if (checking) return;

    checking = true;

    try {
        const configs = await query(
            `SELECT guild_id
             FROM formula1_guild_config
             WHERE enabled = TRUE
               AND news_channel_id IS NOT NULL`,
        );

        for (const config of configs.rows) {
            try {
                const result = await publishLatestNews(
                    client,
                    config.guild_id,
                    NEWS_LIMIT,
                );

                if (result.published > 0) {
                    console.log(
                        `[PITLANE F1] ${result.published} notícia(s) publicada(s) automaticamente.`,
                    );
                }
            } catch (error) {
                console.error(
                    `[PITLANE F1] Erro nas notícias do servidor ${config.guild_id}:`,
                    error,
                );
            }
        }
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro ao verificar notícias automáticas:',
            error,
        );
    } finally {
        checking = false;
    }
}

export function startNewsScheduler(client) {
    console.log(
        '[PITLANE F1] Agendador de notícias iniciado. Intervalo: 5 minutos.',
    );

    checkAutomaticNews(client);

    setInterval(() => {
        checkAutomaticNews(client);
    }, CHECK_INTERVAL);
}
