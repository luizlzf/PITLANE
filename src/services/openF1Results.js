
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

async function fetchJson(url) {
    const response = await fetch(url, {
        headers: {
            Accept: 'application/json',
            'User-Agent': 'PITLANE-F1/1.0',
        },
        signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
        throw new Error(`API retornou HTTP ${response.status}.`);
    }

    return response.json();
}

function getDate(value) {
    return value ? value.slice(0, 10) : null;
}

export async function getOpenF1Results(season, round, session) {
    const sessionName = SESSION_NAMES[session];

    if (!sessionName) {
        throw new Error('Sessão inválida.');
    }

    // Localiza a etapa no calendário oficial.
    const scheduleUrl =
        `${JOLPICA_BASE}/${season}/${round}.json?limit=1`;

    const scheduleData = await fetchJson(scheduleUrl);
    const race = scheduleData?.MRData?.RaceTable?.Races?.[0];

    if (!race) {
        throw new Error(
            `Etapa ${round} não encontrada na temporada ${season}.`
        );
    }

    const raceDate = getDate(race.date);

    // Busca as reuniões da temporada no OpenF1.
    const meetingsUrl = new URL(`${OPENF1_BASE}/meetings`);
    meetingsUrl.searchParams.set('year', String(season));

    const meetings = await fetchJson(meetingsUrl);

    if (!Array.isArray(meetings)) {
        throw new Error('Resposta inválida do OpenF1.');
    }

    // Identifica o fim de semana que contém a data da corrida.
    const meeting = meetings.find(item => {
        const start = getDate(item.date_start);
        const end = getDate(item.date_end);

        return start && end && raceDate >= start && raceDate <= end;
    });

    if (!meeting) {
        throw new Error(
            `Não foi possível localizar o GP da etapa ${round} no OpenF1.`
        );
    }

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

    const resultsUrl = new URL(`${OPENF1_BASE}/session_result`);
    resultsUrl.searchParams.set(
        'session_key',
        String(selectedSession.session_key)
    );

    const driversUrl = new URL(`${OPENF1_BASE}/drivers`);
    driversUrl.searchParams.set(
        'session_key',
        String(selectedSession.session_key)
    );

    const [results, drivers] = await Promise.all([
        fetchJson(resultsUrl),
        fetchJson(driversUrl),
    ]);

    if (!Array.isArray(results) || !results.length) {
        return {
            available: false,
            session: sessionName,
            results: [],
        };
    }

    const driverMap = new Map(
        (drivers || []).map(driver => [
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
        session: sessionName,
        raceName: race.raceName || meeting.meeting_name,
        circuit: meeting.circuit_short_name || '',
        results: orderedResults.map(item => {
            const driver = driverMap.get(item.driver_number);

            const duration = Array.isArray(item.duration)
                ? item.duration
                    .map(value => value == null ? '-' : `${value} s`)
                    .join(' | ')
                : item.duration != null
                    ? `${item.duration} s`
                    : null;

            const gap = Array.isArray(item.gap_to_leader)
                ? item.gap_to_leader
                    .map(value => value == null ? '-' : `${value} s`)
                    .join(' | ')
                : item.gap_to_leader != null
                    ? `${item.gap_to_leader} s`
                    : 'Líder';

            return {
                position: item.position ?? '-',
                driver: driver?.full_name ||
                    `Piloto ${item.driver_number}`,
                code: driver?.name_acronym || '',
                team: driver?.team_name || 'Equipe desconhecida',
                points: item.points ?? '0',
                time: item.dnf
                    ? 'DNF'
                    : item.dns
                        ? 'DNS'
                        : duration || '-',
                gap,
                laps: item.number_of_laps ?? '-',
                fastestLap: null,
            };
        }),
    };
}
