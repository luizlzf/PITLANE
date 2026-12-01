
const OPENF1_API = 'https://api.openf1.org/v1';

async function fetchOpenF1(endpoint) {
    const response = await fetch(
        `${OPENF1_API}${endpoint}`,
        {
            headers: {
                Accept: 'application/json',
                'User-Agent': 'PITLANE-F1/1.0',
            },
            signal: AbortSignal.timeout(20000),
        },
    );

    if (!response.ok) {
        throw new Error(
            `OpenF1 retornou HTTP ${response.status}`,
        );
    }

    return response.json();
}

export async function getCircuitDetails(
    season = new Date().getFullYear(),
) {
    const meetings = await fetchOpenF1(
        `/meetings?year=${season}`,
    );

    if (!Array.isArray(meetings) || meetings.length === 0) {
        throw new Error(
            `Nenhum circuito encontrado para ${season}.`,
        );
    }

    const circuits = new Map();

    for (const meeting of meetings) {
        if (meeting.is_cancelled) continue;

        if (
            meeting.circuit_key == null
            || !meeting.circuit_short_name
        ) {
            continue;
        }

        const circuitKey = String(meeting.circuit_key);

        if (!circuits.has(circuitKey)) {
            circuits.set(circuitKey, {
                circuitKey,
                name: meeting.circuit_short_name,
                locality: meeting.location || null,
                country: meeting.country_name || null,
                type: meeting.circuit_type || null,
                image: meeting.circuit_image || null,
                infoUrl: meeting.circuit_info_url || null,
                grandPrix: meeting.meeting_name || null,
                season,
            });

            continue;
        }

        const existing = circuits.get(circuitKey);

        if (!existing.infoUrl && meeting.circuit_info_url) {
            existing.infoUrl = meeting.circuit_info_url;
        }

        if (!existing.image && meeting.circuit_image) {
            existing.image = meeting.circuit_image;
        }
    }

    const result = [...circuits.values()];

    console.log(
        `[PITLANE F1] ${result.length} circuitos encontrados na temporada ${season}.`,
    );

    return result;
}
