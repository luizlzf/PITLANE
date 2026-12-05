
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

function formatSeconds(value) {
    if (value == null) return '-';
    if (typeof value !== 'number') return String(value);
    return `${value.toFixed(3)} s`;
}

function formatSessionValue(value) {
    if (Array.isArray(value)) {
        return value.map(formatSeconds).join(' | ');
    }

    return formatSeconds(value);
}

export async function getOpenF1Results(season, round, session) {
    const sessionName = SESSION_NAMES[session];

    if (!sessionName) {
        throw new Error('Sessão inválida.');
    }

    const scheduleUrl =
        `${JOLPICA_BASE}/${season}/${round}.json?limit=1`;

    const scheduleData = await fetchJson(scheduleUrl);
    const race = scheduleData?.MRData?.RaceTable?.Races?.[0];

    if (!race) {
        throw new Error(
            `Etapa ${round} não encontrada na temporada ${season}.`
        );
    }

    const raceDate = race.date;

    const meetingsUrl = new URL(`${OPENF1_BASE}/meetings`);
    meetingsUrl.searchParams.set('year', String(season));

    const meetings = await fetchJson(meetingsUrl);

    if (!Array.isArray(meetings)) {
        throw new Error('Resposta inválida do OpenF1.');
    }

    const meeting = meetings.find(item => {
        const start = item.date_start?.slice(0, 10);
        const end = item.date_end?.slice(0, 10);

        return start && end &&
            raceDate >= start &&
            raceDate <= end;
    });

    if (!meeting) {
        throw new Error(
            `GP da etapa ${round} não encontrado no OpenF1.`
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
