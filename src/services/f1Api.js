
const API_BASE = 'https://api.jolpi.ca/ergast/f1';

const SESSION_NAMES = {
    FirstPractice: 'Treino Livre 1',
    SecondPractice: 'Treino Livre 2',
    ThirdPractice: 'Treino Livre 3',
    SprintQualifying: 'Classificação Sprint',
    SprintShootout: 'Classificação Sprint',
    Sprint: 'Corrida Sprint',
    Qualifying: 'Classificação',
};

function formatDate(date, time) {
    if (!date) return 'Horário a confirmar';

    const iso = `${date}T${time || '00:00:00Z'}`;
    const parsed = new Date(iso);

    if (Number.isNaN(parsed.getTime())) {
        return 'Horário a confirmar';
    }

    return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(parsed);
}

function getISODate(date, time) {
    if (!date) return null;

    const normalizedTime = time || '00:00:00Z';
    const iso = `${date}T${normalizedTime}`;

    return Number.isNaN(new Date(iso).getTime())
        ? null
        : new Date(iso).toISOString();
}

export async function getSeasonCalendar(
    season = new Date().getFullYear(),
) {
    const response = await fetch(
        `${API_BASE}/${season}.json?limit=100`,
        {
            headers: {
                'User-Agent': 'PITLANE-F1/1.0',
                'Accept': 'application/json',
            },
            signal: AbortSignal.timeout(15000),
        },
    );

    if (!response.ok) {
        throw new Error(`Erro na API da F1: HTTP ${response.status}`);
    }

    const data = await response.json();
    const races = data?.MRData?.RaceTable?.Races;

    if (!Array.isArray(races)) {
        throw new Error('A API não retornou um calendário válido.');
    }

    return races.map((race) => {
        const circuit = race.Circuit;
        const location = circuit.Location;

        const sessions = Object.entries(SESSION_NAMES)
            .filter(([key]) => race[key]?.date)
            .map(([key, name]) => ({
                key,
                name,
                date: formatDate(
                    race[key].date,
                    race[key].time,
                ),
                dateISO: getISODate(
                    race[key].date,
                    race[key].time,
                ),
            }));

        return {
            round: Number(race.round),
            season: Number(race.season),
            name: race.raceName,
            circuit: circuit.circuitName,
            locality: location.locality,
            country: location.country,
            raceDate: formatDate(race.date, race.time),
            raceDateISO: getISODate(race.date, race.time),
            sessions,
            url: race.url,
        };
    });
}
