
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

    const meetingsUrl = new URL(`${API_BASE}/meetings`);
    meetingsUrl.searchParams.set('year', String(season));

    const meetings = await fetchOpenF1(meetingsUrl);

    if (!Array.isArray(meetings) || !meetings.length) {
        return { available: false, session: sessionName, results: [] };
    }

    const orderedMeetings = [...meetings]
        .filter(meeting => !meeting.is_testing)
        .sort((a, b) =>
            new Date(a.date_start) - new Date(b.date_start)
        );

    const meeting = orderedMeetings[round - 1];

    if (!meeting) {
        throw new Error(`Etapa ${round} não encontrada na temporada ${season}.`);
    }

    const sessionsUrl = new URL(`${API_BASE}/sessions`);
    sessionsUrl.searchParams.set(
        'meeting_key',
        String(meeting.meeting_key)
    );
    sessionsUrl.searchParams.set('session_name', sessionName);

    const sessions = await fetchOpenF1(sessionsUrl);

    if (!Array.isArray(sessions) || !sessions.length) {
        return { available: false, session: sessionName, results: [] };
    }

    const selectedSession = sessions[0];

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
        return { available: false, session: sessionName, results: [] };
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
        raceName: meeting.meeting_name || 'Grande Prêmio',
        circuit: meeting.circuit_short_name || '',
        results: orderedResults.map(item => {
            const driver = driverMap.get(item.driver_number);

            const duration = Array.isArray(item.duration)
                ? item.duration.filter(Boolean).join(' / ')
                : item.duration;

            const gap = Array.isArray(item.gap_to_leader)
                ? item.gap_to_leader.filter(value => value !== null).join(' / ')
                : item.gap_to_leader;

            return {
                position: item.position ?? '-',
                driver: driver?.full_name ||
                    `Piloto ${item.driver_number}`,
                code: driver?.name_acronym || '',
                team: driver?.team_name || 'Equipe desconhecida',
                points: item.points ?? '0',
                time: duration != null
                    ? `${duration} s`
                    : item.dnf ? 'DNF' : item.dns ? 'DNS' : '-',
                gap: gap != null ? `${gap} s` : 'Líder',
                laps: item.number_of_laps ?? '-',
                fastestLap: null,
            };
        }),
    };
}
