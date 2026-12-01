const API_BASE = 'https://api.jolpi.ca/ergast/f1';

async function fetchStandings(endpoint) {
    const response = await fetch(
        `${API_BASE}/${endpoint}.json?limit=100`,
        {
            headers: {
                'User-Agent': 'PITLANE-F1/1.0',
                'Accept': 'application/json',
            },
            signal: AbortSignal.timeout(15000),
        },
    );

    if (!response.ok) {
        throw new Error(
            `Erro ao consultar classificação: HTTP ${response.status}`,
        );
    }

    return response.json();
}

export async function getDriverStandings(season, round = null) {
    const endpoint = round
        ? `${season}/${round}/driverstandings`
        : `${season}/driverstandings`;

    const data = await fetchStandings(endpoint);

    const standings =
        data?.MRData?.StandingsTable?.StandingsLists?.[0];

    if (!standings?.DriverStandings?.length) {
        throw new Error('Classificação de pilotos ainda indisponível.');
    }

    return {
        season: standings.season,
        round: standings.round,
        standings: standings.DriverStandings.map((item) => ({
            position: item.position,
            driver: `${item.Driver.givenName} ${item.Driver.familyName}`,
            team: item.Constructors?.at(-1)?.name || 'Sem equipe',
            points: Number(item.points),
            wins: Number(item.wins),
        })),
    };
}

export async function getConstructorStandings(season, round = null) {
    const endpoint = round
        ? `${season}/${round}/constructorstandings`
        : `${season}/constructorstandings`;

    const data = await fetchStandings(endpoint);

    const standings =
        data?.MRData?.StandingsTable?.StandingsLists?.[0];

    if (!standings?.ConstructorStandings?.length) {
        throw new Error('Classificação de construtores ainda indisponível.');
    }

    return {
        season: standings.season,
        round: standings.round,
        standings: standings.ConstructorStandings.map((item) => ({
            position: item.position,
            team: item.Constructor.name,
            points: Number(item.points),
            wins: Number(item.wins),
        })),
    };
}
