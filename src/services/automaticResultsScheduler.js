import { query } from '../database/database.js';
import { getSeasonCalendar } from './f1Api.js';
import {
    getOpenF1SessionInfo,
} from './openF1Results.js';
import {
    publishSessionResults,
    publishStartingGrid,
} from './resultsPublisher.js';

const CHECK_INTERVAL = 3 * 60 * 1000;

let checking = false;

const SESSION_MAP = {
    FirstPractice: 'practice1',
    SecondPractice: 'practice2',
    ThirdPractice: 'practice3',
    Qualifying: 'qualifying',
    Sprint: 'sprint',
};

async function wasAlreadyPublished(
    guildId,
    season,
    round,
    sessionKey,
    resultType,
) {
    const result = await query(
        `SELECT id
         FROM formula1_auto_results_published
         WHERE guild_id = $1
           AND season = $2
           AND round = $3
           AND session_key = $4
           AND result_type = $5
           AND status = 'sent'
         LIMIT 1`,
        [
            guildId,
            season,
            round,
            sessionKey,
            resultType,
        ],
    );

    return result.rows.length > 0;
}

async function markAsPublished(
    guildId,
    season,
    round,
    sessionKey,
    resultType,
    messageId = null,
) {
    await query(
        `INSERT INTO formula1_auto_results_published (
            guild_id,
            season,
            round,
            session_key,
            result_type,
            status,
            message_id,
            published_at
        )
        VALUES ($1, $2, $3, $4, $5, 'sent', $6, CURRENT_TIMESTAMP)
        ON CONFLICT (
            guild_id,
            season,
            round,
            session_key,
            result_type
        )
        DO UPDATE SET
            status = 'sent',
            message_id = EXCLUDED.message_id,
            published_at = CURRENT_TIMESTAMP`,
        [
            guildId,
            season,
            round,
            sessionKey,
            resultType,
            messageId,
        ],
    );
}

async function processPublication(
    client,
    guildId,
    season,
    round,
    sessionKey,
    session,
    resultType,
) {
    if (
        await wasAlreadyPublished(
            guildId,
            season,
            round,
            sessionKey,
            resultType,
        )
    ) {
        return;
    }

    try {
        let publication;

        if (resultType === 'grid') {
            publication = await publishStartingGrid(
                client,
                guildId,
                season,
                round,
            );
        } else {
            publication = await publishSessionResults(
                client,
                guildId,
                season,
                round,
                session,
                'atual',
            );
        }

        await markAsPublished(
            guildId,
            season,
            round,
            sessionKey,
            resultType,
        );

        console.log(
            `[PITLANE F1] ${resultType === 'grid' ? 'Grid' : 'Resultado'} publicado: ${publication.raceName} - ${session || 'qualifying'} | Servidor ${guildId}`,
        );
    } catch (error) {
        console.log(
            `[PITLANE F1] ${resultType === 'grid' ? 'Grid' : 'Resultado'} ainda indisponível ou não publicado (${sessionKey}): ${error.message}`,
        );
    }
}

async function processSession(
    client,
    guildId,
    season,
    race,
    calendarSession,
) {
    const session = SESSION_MAP[calendarSession.key];

    if (!session || !calendarSession.dateISO) {
        return;
    }

    const sessionStart = new Date(calendarSession.dateISO);

    if (
        Number.isNaN(sessionStart.getTime()) ||
        sessionStart.getTime() > Date.now()
    ) {
        return;
    }

    const sessionInfo = await getOpenF1SessionInfo(
        season,
        race.round,
        session,
    );

    if (!sessionInfo?.ended) {
        return;
    }

    await processPublication(
        client,
        guildId,
        season,
        race.round,
        calendarSession.key,
        session,
        'results',
    );

    if (session === 'qualifying') {
        await processPublication(
            client,
            guildId,
            season,
            race.round,
            calendarSession.key,
            session,
            'grid',
        );
    }
}

async function processRace(
    client,
    guildId,
    season,
    race,
) {
    if (!race.raceDateISO) {
        return;
    }

    const raceStart = new Date(race.raceDateISO);

    if (
        Number.isNaN(raceStart.getTime()) ||
        raceStart.getTime() > Date.now()
    ) {
        return;
    }

    const sessionInfo = await getOpenF1SessionInfo(
        season,
        race.round,
        'race',
    );

    if (!sessionInfo?.ended) {
        return;
    }

    await processPublication(
        client,
        guildId,
        season,
        race.round,
        'Race',
        'race',
        'results',
    );
}

async function checkAutomaticResults(client) {
    if (checking) return;

    checking = true;

    try {
        const season = new Date().getFullYear();

        const guildsResult = await query(
            `SELECT guild_id
             FROM formula1_guild_config
             WHERE enabled = TRUE
               AND results_channel_id IS NOT NULL`,
        );

        if (!guildsResult.rows.length) {
            return;
        }

        const calendar = await getSeasonCalendar(season);

        for (const guild of guildsResult.rows) {
            const guildId = guild.guild_id;

            for (const race of calendar) {
                for (const session of race.sessions || []) {
                    await processSession(
                        client,
                        guildId,
                        season,
                        race,
                        session,
                    );
                }

                await processRace(
                    client,
                    guildId,
                    season,
                    race,
                );
            }
        }
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro no agendador de resultados:',
            error,
        );
    } finally {
        checking = false;
    }
}

export function startAutomaticResultsScheduler(client) {
    console.log(
        '[PITLANE F1] Agendador automático de resultados iniciado.',
    );

    checkAutomaticResults(client);

    setInterval(
        () => checkAutomaticResults(client),
        CHECK_INTERVAL,
    );
}
