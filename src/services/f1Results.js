const API_BASE = 'https://api.jolpi.ca/ergast/f1';

const SESSION_CONFIG = {
    race: {
        endpoint: 'results',
        resultKey: 'Results',
        title: 'Corrida',
    },
    qualifying: {
        endpoint: 'qualifying',
        resultKey: 'QualifyingResults',
        title: 'Classificação',
    },
    sprint: {
        endpoint: 'sprint',
        resultKey: 'SprintResults',
        title: 'Corrida Sprint',
    },
};

async function fetchF1(endpoint) {
    const response = await fetch(endpoint, {
        headers: {
            'Accept': 'application/json',
            'User-Agent': 'PITLANE-F1/1.0',
        },
        signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
        throw new Error(`API F1 retornou HTTP ${response.status}`);
    }

    return response.json();
}

export async function getSessionResults(
    season,
    round,
    session = 'race',
) {
    const config = SESSION_CONFIG[session];

    if (!config) {
        throw new Error(
            'Sessão inválida. Use race, qualifying ou sprint.',
        );
    }

    const url = `${API_BASE}/${season}/${round}/${config.endpoint}.json?limit=100`;

    const data = await fetchF1(url);

    const race = data?.MRData?.RaceTable?.Races?.[0];

    if (!race) {
        throw new Error('Corrida não encontrada.');
    }

    const results = race[config.resultKey];

    if (!Array.isArray(results) || results.length === 0) {
        return {
            available: false,
            season,
            round,
            session: config.title,
            raceName: race.raceName,
            results: [],
        };
    }

    return {
        available: true,
        season,
        round,
        session: config.title,
        raceName: race.raceName,
        circuit: race.Circuit?.circuitName,
        date: race.date,
        results: results.map((item) => ({
            position: item.position || '-',
            driver: [
                item.Driver?.givenName,
                item.Driver?.familyName,
            ].filter(Boolean).join(' ') || 'Piloto desconhecido',
            code: item.Driver?.code || '',
            team: item.Constructor?.name || 'Equipe desconhecida',
            points: item.points || '0',
            time: item.Time?.time || item.status || '-',
            fastestLap: item.FastestLap?.Time?.time || null,
        })),
    };
}
