
const OPENF1_BASE = 'https://api.openf1.org/v1';
const JOLPICA_BASE = 'https://api.jolpi.ca/ergast/f1';

const SESSION_NAMES = {
    practice1: 'Practice 1',
    practice2: 'Practice 2',
    practice3: 'Practice 3',
    qualifying: 'Qualifying',
    sprint: 'Sprint',
    race: 'Race',
};

const REQUEST_INTERVAL = 2200;
const CACHE_TTL = 10 * 60 * 1000;
const MAX_RETRIES = 3;

const cache = new Map();

let nextAllowedRequest = 0;
let requestQueue = Promise.resolve();

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function waitForOpenF1Slot() {
    const task = requestQueue.then(async () => {
        const wait = Math.max(
            0,
            nextAllowedRequest - Date.now()
        );

        if (wait > 0) await sleep(wait);

        nextAllowedRequest = Date.now() + REQUEST_INTERVAL;
    });

    requestQueue = task.catch(() => {});
    await task;
}

function getRetryDelay(response, attempt) {
    const retryAfter = response.headers.get('retry-after');

    if (retryAfter) {
        const seconds = Number(retryAfter);

        if (Number.isFinite(seconds)) {
            return Math.max(1000, seconds * 1000);
        }

        const retryDate = Date.parse(retryAfter);

        if (!Number.isNaN(retryDate)) {
            return Math.max(1000, retryDate - Date.now());
        }
    }

    return 5000 * (2 ** attempt);
}

async function fetchJson(url, options = {}) {
    const urlString = url instanceof URL
        ? url.toString()
        : String(url);

    const isOpenF1 = urlString.startsWith(OPENF1_BASE);
    const forceRefresh = options.forceRefresh === true;

    const cached = cache.get(urlString);

    if (
        !forceRefresh &&
        cached &&
        Date.now() - cached.time < CACHE_TTL
    ) {
        return cached.data;
    }

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
        if (isOpenF1) {
            await waitForOpenF1Slot();
        }

        let response;

        try {
            response = await fetch(urlString, {
                headers: {
                    Accept: 'application/json',
                    'User-Agent': 'PITLANE-F1/1.0',
                },
                signal: AbortSignal.timeout(20000),
            });
        } catch (error) {
            throw new Error(
                `Falha ao consultar ${new URL(urlString).pathname}: ${error.message}`
            );
        }

        if (response.status === 429) {
            if (attempt < MAX_RETRIES) {
                const delay = getRetryDelay(response, attempt);

                console.warn(
                    `[PITLANE F1] HTTP 429 na API. Nova tentativa em ${Math.ceil(delay / 1000)}s.`
                );

                await sleep(delay);
                continue;
            }

            if (isOpenF1) {
                console.warn(
                    '[PITLANE F1] OpenF1 continua limitando as consultas. Os resultados serão verificados novamente no próximo ciclo.'
                );

                return [];
            }
        }

        if (
            isOpenF1 &&
            (response.status === 401 || response.status === 403)
        ) {
            console.warn(
                `[PITLANE F1] OpenF1 bloqueou temporariamente o acesso (HTTP ${response.status}). Aguardando liberação dos dados.`
            );

            return [];
        }

        if (!response.ok) {
            const body = await response.text().catch(() => '');

            throw new Error(
                `API retornou HTTP ${response.status} em ${new URL(urlString).pathname}. ${body.slice(0, 200)}`
            );
        }

        const data = await response.json();

        if (Array.isArray(data) && data.length > 0) {
            cache.set(urlString, {
                data,
                time: Date.now(),
            });
        }

        return data;
    }

    return [];
}

function formatSeconds(value) {
    if (value == null) return '-';

    if (typeof value !== 'number') {
        return String(value);
    }

    return `${value.toFixed(3)} s`;
}

function formatSessionValue(value) {
    if (Array.isArray(value)) {
        return value.map(formatSeconds).join(' | ');
    }

    return formatSeconds(value);
}

async function getRaceAndMeeting(season, round) {
    const scheduleUrl =
        `${JOLPICA_BASE}/${season}/${round}.json?limit=1`;

    const scheduleData = await fetchJson(scheduleUrl);
    const race = scheduleData?.MRData?.RaceTable?.Races?.[0];

    if (!race) {
        throw new Error(
            `Etapa ${round} não encontrada na temporada ${season}.`
        );
    }

    const meetingsUrl = new URL(`${OPENF1_BASE}/meetings`);
    meetingsUrl.searchParams.set('year', String(season));

    const meetings = await fetchJson(meetingsUrl);

    if (!Array.isArray(meetings) || !meetings.length) {
        return {
            available: false,
            race,
            meeting: null,
        };
    }

    const meeting = meetings.find(item => {
        const start = item.date_start?.slice(0, 10);
        const end = item.date_end?.slice(0, 10);

        return start && end &&
            race.date >= start &&
            race.date <= end;
    });

    if (!meeting) {
        return {
            available: false,
            race,
            meeting: null,
        };
    }

    return { available: true, race, meeting };
}

async function getSessionMetadata(season, round, session) {
    const sessionName = SESSION_NAMES[session];

    if (!sessionName) {
        throw new Error('Sessão inválida.');
    }

    const raceData = await getRaceAndMeeting(season, round);

    if (!raceData.available) {
        return {
            available: false,
            session: sessionName,
            results: [],
        };
    }

    const { race, meeting } = raceData;

    const sessionsUrl = new URL(`${OPENF1_BASE}/sessions`);
    sessionsUrl.searchParams.set(
        'meeting_key',
        String(meeting.meeting_key)
    );
    sessionsUrl.searchParams.set('session_name', sessionName);

    const sessions = await fetchJson(sessionsUrl);

    if (!Array.isArray(sessions) || !sessions.length) {
        return {
            available: false,
            session: sessionName,
            results: [],
        };
    }

    const selectedSession = sessions[0];

    return {
        available: true,
        season,
        round,
        session: sessionName,
        sessionKey: String(selectedSession.session_key),
        dateStart: selectedSession.date_start || null,
        dateEnd: selectedSession.date_end || null,
        race,
        meeting,
    };
}

export async function getOpenF1SessionInfo(
    season,
    round,
    session
) {
    const metadata = await getSessionMetadata(
        season,
        round,
        session
    );

    if (!metadata.available) return metadata;

    return {
        available: true,
        session: metadata.session,
        sessionKey: metadata.sessionKey,
        dateStart: metadata.dateStart,
        dateEnd: metadata.dateEnd,
        ended: metadata.dateEnd
            ? Date.now() >= Date.parse(metadata.dateEnd)
            : false,
    };
}

export async function getOpenF1Results(season, round, session) {
    const metadata = await getSessionMetadata(
        season,
        round,
        session
    );

    if (!metadata.available) {
        return {
            available: false,
            session: metadata.session || session,
            results: [],
        };
    }

    const resultsUrl = new URL(`${OPENF1_BASE}/session_result`);
    resultsUrl.searchParams.set(
        'session_key',
        metadata.sessionKey
    );

    const driversUrl = new URL(`${OPENF1_BASE}/drivers`);
    driversUrl.searchParams.set(
        'session_key',
        metadata.sessionKey
    );

    const [results, drivers] = await Promise.all([
        fetchJson(resultsUrl, { forceRefresh: true }),
        fetchJson(driversUrl),
    ]);

    if (
        !Array.isArray(results) ||
        !results.length ||
        !Array.isArray(drivers) ||
        !drivers.length
    ) {
        return {
            available: false,
            session: metadata.session,
            results: [],
        };
    }

    const driverMap = new Map(
        drivers.map(driver => [
            driver.driver_number,
            driver,
        ])
    );

    const orderedResults = [...results].sort(
        (a, b) => (a.position ?? 999) - (b.position ?? 999)
    );

    return {
        available: true,
        season,
        round,
        session: metadata.session,
        raceName: metadata.race.raceName ||
            metadata.meeting.meeting_name,
        circuit: metadata.meeting.circuit_short_name || '',
        dateEnd: metadata.dateEnd,
        results: orderedResults.map(item => {
            const driver = driverMap.get(item.driver_number);

            let time = formatSessionValue(item.duration);

            if (item.dsq) time = 'DSQ';
            else if (item.dnf) time = 'DNF';
            else if (item.dns) time = 'DNS';

            return {
                position: item.position ?? '-',
                driver: driver?.full_name ||
                    `Piloto ${item.driver_number}`,
                code: driver?.name_acronym || '',
                team: driver?.team_name || 'Equipe desconhecida',
                points: item.points ?? 0,
                time,
                gap: formatSessionValue(item.gap_to_leader),
                laps: item.number_of_laps ?? '-',
                fastestLap: null,
            };
        }),
    };
}

export async function getOpenF1StartingGrid(
    season,
    round,
    session = 'qualifying'
) {
    const metadata = await getSessionMetadata(
        season,
        round,
        session
    );

    if (!metadata.available) {
        return {
            available: false,
            results: [],
        };
    }

    const gridUrl = new URL(`${OPENF1_BASE}/starting_grid`);
    gridUrl.searchParams.set(
        'session_key',
        metadata.sessionKey
    );

    const driversUrl = new URL(`${OPENF1_BASE}/drivers`);
    driversUrl.searchParams.set(
        'session_key',
        metadata.sessionKey
    );

    const [grid, drivers] = await Promise.all([
        fetchJson(gridUrl, { forceRefresh: true }),
        fetchJson(driversUrl),
    ]);

    if (
        !Array.isArray(grid) ||
        !grid.length ||
        !Array.isArray(drivers) ||
        !drivers.length
    ) {
        return {
            available: false,
            results: [],
        };
    }

    const driverMap = new Map(
        drivers.map(driver => [
            driver.driver_number,
            driver,
        ])
    );

    const orderedGrid = [...grid].sort(
        (a, b) => (a.position ?? 999) - (b.position ?? 999)
    );

    return {
        available: true,
        season,
        round,
        raceName: metadata.race.raceName ||
            metadata.meeting.meeting_name,
        circuit: metadata.meeting.circuit_short_name || '',
        sessionKey: metadata.sessionKey,
        results: orderedGrid.map(item => {
            const driver = driverMap.get(item.driver_number);

            return {
                position: item.position ?? '-',
                driver: driver?.full_name ||
                    `Piloto ${item.driver_number}`,
                code: driver?.name_acronym || '',
                team: driver?.team_name || 'Equipe desconhecida',
                lapDuration: formatSeconds(item.lap_duration),
            };
        }),
    };
}
