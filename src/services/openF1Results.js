const API_BASE = 'https://api.openf1.org/v1';

const SESSION_NAMES = {
    practice1: 'Practice 1',
    practice2: 'Practice 2',
    practice3: 'Practice 3',
    qualifying: 'Qualifying',
    sprint: 'Sprint',
    race: 'Race',
};

async function fetchOpenF1(endpoint) {
    const response = await fetch(endpoint, {
        headers: {
            Accept: 'application/json',
            'User-Agent': 'PITLANE-F1/1.0',
        },
        signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
        throw new Error(`OpenF1 retornou HTTP ${response.status}.`);
    }

    return response.json();
}

export async function getOpenF1Results(season, round, session) {
    const sessionName = SESSION_NAMES[session];

    if (!sessionName) {
        throw new Error('Sessão inválida.');
    }

    const sessionsUrl = new URL(`${API_BASE}/sessions`);
    sessionsUrl.searchParams.set('year', String(season));
    sessionsUrl.searchParams.set('session_name', sessionName);
    sessionsUrl.searchParams.set('session_type',
        session.startsWith('practice') ? 'Practice' :
        session === 'race' ? 'Race' :
        session === 'sprint' ? 'Race' : 'Qualifying'
    );

    const sessions = await fetchOpenF1(sessionsUrl);

    if (!Array.isArray(sessions) || !sessions.length) {
        return {
            available: false,
            session: sessionName,
            results: [],
        };
    }

    const selectedSession = sessions
        .filter(item => item.session_key)
        .sort((a, b) =>
            new Date(a.date_start) - new Date(b.date_start)
        )[round - 1];

    if (!selectedSession) {
        return {
            available: false,
            session: sessionName,
            results: [],
        };
    }

    const resultsUrl = new URL(`${API_BASE}/session_result`);
    resultsUrl.searchParams.set(
        'session_key',
        String(selectedSession.session_key)
    );

    const driversUrl = new URL(`${API_BASE}/drivers`);
    driversUrl.searchParams.set(
        'session_key',
        String(selectedSession.session_key)
    );

    const [results, drivers] = await Promise.all([
        fetchOpenF1(resultsUrl),
        fetchOpenF1(driversUrl),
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
        (a, b) => a.position - b.position
    );

    return {
        available: true,
        season,
        round,
        session: sessionName,
        raceName: selectedSession.meeting_name || 'Grande Prêmio',
        circuit: selectedSession.circuit_short_name || '',
        results: orderedResults.map(item => {
            const driver = driverMap.get(item.driver_number);

            return {
                position: item.position ?? '-',
                driver: driver?.full_name || `Piloto ${item.driver_number}`,
                code: driver?.name_acronym || '',
                team: driver?.team_name || 'Equipe desconhecida',
                points: '0',
                time: item.duration != null
                    ? `${item.duration} s`
                    : item.gap_to_leader || '-',
                gap: item.gap_to_leader || 'Líder',
                laps: item.number_of_laps ?? '-',
                fastestLap: null,
            };
        }),
    };
}
