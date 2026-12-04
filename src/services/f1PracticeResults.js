
const API_BASE = 'https://api.jolpi.ca/f1/alpha';

const PRACTICE_SESSIONS = {
    practice1: 'FP1',
    practice2: 'FP2',
    practice3: 'FP3',
};

async function fetchJolpica(endpoint) {
    const url = `${API_BASE}/${endpoint}`;

    const response = await fetch(url, {
        headers: {
            Accept: 'application/json',
            'User-Agent': 'PITLANE-F1/1.0',
        },
        signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
        const details = await response.text();

        throw new Error(
            `Jolpica HTTP ${response.status}: ${details.slice(0, 250)}`
        );
    }

    return response.json();
}

function findRoundId(schedule, wantedRound) {
    const visited = new Set();

    function search(value) {
        if (!value || typeof value !== 'object' || visited.has(value)) {
            return null;
        }

        visited.add(value);

        if (Array.isArray(value)) {
            for (const item of value) {
                const found = search(item);
                if (found) return found;
            }

            return null;
        }

        const roundObject = value.round;

        if (roundObject && typeof roundObject === 'object') {
            const number = Number(
                roundObject.round
                ?? roundObject.number
                ?? roundObject.round_number
            );

            const id = roundObject.id ?? roundObject.round_id;

            if (number === wantedRound && id) {
                return id;
            }
        }

        const number = Number(
            value.round_number
            ?? value.roundNumber
            ?? value.round
        );

        const id = value.id ?? value.round_id;

        if (
            number === wantedRound
            && id
            && String(id).startsWith('round_')
        ) {
            return id;
        }

        for (const child of Object.values(value)) {
            const found = search(child);
            if (found) return found;
        }

        return null;
    }

    return search(schedule);
}

function findResultsArray(payload) {
    const visited = new Set();

    function search(value) {
        if (!value || typeof value !== 'object' || visited.has(value)) {
            return null;
        }

        visited.add(value);

        if (Array.isArray(value)) {
            if (
                value.length > 0
                && value.some((item) =>
                    item && typeof item === 'object'
                    && (
                        item.position != null
                        || item.driver != null
                        || item.driver_name != null
                    )
                )
            ) {
                return value;
            }

            for (const item of value) {
                const found = search(item);
                if (found) return found;
            }

            return null;
        }

        for (const child of Object.values(value)) {
            const found = search(child);
            if (found) return found;
        }

        return null;
    }

    return search(payload);
}

function getName(value, fallback) {
    if (typeof value === 'string') return value;

    if (value && typeof value === 'object') {
        return value.full_name
            ?? value.name
            ?? value.display_name
            ?? [
                value.given_name ?? value.givenName,
                value.family_name ?? value.familyName,
            ].filter(Boolean).join(' ')
            ?? fallback;
    }

    return fallback;
}

function getGap(result, position) {
    const value =
        result.gap_to_leader
        ?? result.gap
        ?? result.time?.gap
        ?? result.time_difference;

    if (position === 1) return 'Líder';

    if (value === null || value === undefined || value === '') {
        return '—';
    }

    if (typeof value === 'object') {
        return value.display
            ?? value.value
            ?? '—';
    }

    const text = String(value);

    return text.startsWith('+') ? text : `+${text}`;
}

export async function getPracticeResults(season, round, session) {
    const sessionCode = PRACTICE_SESSIONS[session];

    if (!sessionCode) {
        throw new Error('Treino livre inválido.');
    }

    if (season < 2023) {
        throw new Error(
            'A Jolpica Alpha não garante resultados de treinos para temporadas anteriores a 2023.'
        );
    }

    const schedule = await fetchJolpica(
        `schedules/${season}/`
    );

    const roundId = findRoundId(schedule, Number(round));

    if (!roundId) {
        throw new Error(
            `Não foi possível localizar o identificador da etapa ${round} de ${season} no calendário Jolpica.`
        );
    }

    const payload = await fetchJolpica(
        `results/${roundId}/${sessionCode}/`
    );

    const results = findResultsArray(payload);

    if (!results || results.length === 0) {
        return {
            available: false,
            raceName: `Etapa ${round}`,
            session: sessionCode,
            circuit: '',
            results: [],
        };
    }

    const orderedResults = results
        .slice()
        .sort((a, b) => {
            const positionA = Number(a.position ?? 999);
            const positionB = Number(b.position ?? 999);

            return positionA - positionB;
        })
        .map((result, index) => {
            const position = Number(result.position ?? index + 1);

            const driver = getName(
                result.driver ?? result.Driver,
                result.driver_name
                    ?? result.full_name
                    ?? 'Piloto desconhecido'
            );

            const team = getName(
                result.team
                    ?? result.constructor
                    ?? result.Constructor,
                result.team_name
                    ?? result.constructor_name
                    ?? 'Equipe não identificada'
            );

            const laps =
                result.laps_completed
                ?? result.number_of_laps
                ?? result.laps
                ?? 0;

            return {
                position,
                driver,
                team,
                time: result.time?.display
                    ?? result.time?.value
                    ?? result.time
                    ?? '—',
                gap: getGap(result, position),
                laps: Number(laps) || 0,
            };
        });

    return {
        available: true,
        raceName: `Etapa ${round}`,
        circuit: '',
        session: sessionCode,
        results: orderedResults,
    };
}
