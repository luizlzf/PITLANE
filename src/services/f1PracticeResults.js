import { getSeasonCalendar } from './f1Api.js';

const OPENF1_API = 'https://api.openf1.org/v1';

const PRACTICE_SESSIONS = {
    practice1: 'Practice 1',
    practice2: 'Practice 2',
    practice3: 'Practice 3',
};

async function fetchOpenF1(endpoint) {
    const response = await fetch(`${OPENF1_API}/${endpoint}`, {
        headers: {
            Accept: 'application/json',
            'User-Agent': 'PITLANE-F1/1.0',
        },
        signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
        throw new Error(`OpenF1 retornou HTTP ${response.status}.`);
    }

    return response.json();
}

function normalize(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

function formatLapTime(seconds) {
    if (seconds === null || seconds === undefined) {
        return 'Sem tempo';
    }

    const minutes = Math.floor(seconds / 60);
    const remaining = (seconds % 60).toFixed(3);

    if (minutes > 0) {
        return `${minutes}:${remaining.padStart(6, '0')}`;
    }

    return `${remaining}s`;
}

export async function getPracticeResults(
    season,
    round,
    session,
) {
    const sessionName = PRACTICE_SESSIONS[session];

    if (!sessionName) {
        throw new Error('Treino livre inválido.');
    }

    if (season < 2023) {
        throw new Error(
            'A OpenF1 disponibiliza resultados históricos a partir de 2023.',
        );
    }

    const calendar = await getSeasonCalendar(season);
    const race = calendar.find(
        (item) => item.round === Number(round),
    );

    if (!race) {
        throw new Error('Etapa não encontrada no calendário.');
    }

    const meetings = await fetchOpenF1(
        `meetings?year=${season}&country_name=${encodeURIComponent(race.country)}`,
    );

    const meeting = meetings.find((item) =>
        normalize(item.circuit_short_name).includes(
            normalize(race.circuit),
        )
        || normalize(race.circuit).includes(
            normalize(item.circuit_short_name),
        ),
    );

    if (!meeting) {
        throw new Error(
            'Não foi possível localizar essa etapa na OpenF1.',
        );
    }

    const sessions = await fetchOpenF1(
        `sessions?year=${season}&meeting_key=${meeting.meeting_key}`,
    );

    const selectedSession = sessions.find(
        (item) => item.session_name === sessionName,
    );

    if (!selectedSession) {
        throw new Error(
            `${sessionName} não está disponível para essa etapa.`,
        );
    }

    const results = await fetchOpenF1(
        `session_result?session_key=${selectedSession.session_key}`,
    );

    if (!Array.isArray(results) || results.length === 0) {
        return {
            available: false,
            raceName: race.name,
            session: sessionName,
            results: [],
        };
    }

    const drivers = await fetchOpenF1(
        `drivers?session_key=${selectedSession.session_key}`,
    );

    const driverMap = new Map(
        drivers.map((driver) => [
            driver.driver_number,
            driver,
        ]),
    );

    const orderedResults = results
        .sort((a, b) => a.position - b.position)
        .map((result) => {
            const driver = driverMap.get(result.driver_number);

            return {
                position: result.position,
                driver: driver?.full_name || `Carro ${result.driver_number}`,
                team: driver?.team_name || 'Equipe não identificada',
                time: formatLapTime(result.duration),
                gap: result.gap_to_leader === 0
                    ? 'Líder'
                    : result.gap_to_leader == null
                        ? '—'
                        : `+${Number(result.gap_to_leader).toFixed(3)}s`,
                laps: result.number_of_laps ?? 0,
            };
        });

    return {
        available: true,
        raceName: race.name,
        circuit: race.circuit,
        session: sessionName,
        results: orderedResults,
    };
}
