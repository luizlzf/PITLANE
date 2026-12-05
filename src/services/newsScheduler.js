
import { checkAutomaticNews } from './newsPublisher.js';

const CHECK_INTERVAL = 15 * 60 * 1000;

export function startNewsScheduler(client) {
    console.log(
        '[PITLANE F1] Agendador de notícias iniciado. Intervalo: 15 minutos.',
    );

    // Faz a primeira verificação imediatamente.
    checkAutomaticNews(client);

    // Continua verificando a cada 15 minutos.
    setInterval(() => {
        checkAutomaticNews(client);
    }, CHECK_INTERVAL);
}
