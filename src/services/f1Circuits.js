
const OPENF1_API = 'https://api.openf1.org/v1';

export async function getCircuitDetails(
    season = new Date().getFullYear(),
) {
    const response = await fetch(
        `${OPENF1_API}/meetings?year=${season}`,
        {
            headers: {
                'Accept': 'application/json',
            },
            signal: AbortSignal.timeout(15000),
        },
    );

    if (!response.ok) {
        throw new Error(
            `Erro ao buscar circuitos: HTTP ${response.status}`,
        );
    }

    const meetings = await response.json();
    const circuits = new Map();

    for (const meeting of meetings) {
        if (meeting.is_cancelled) continue;

        if (!circuits.has(meeting.circuit_key)) {
            circuits.set(meeting.circuit_key, {
                circuitKey: meeting.circuit_key,
                name: meeting.circuit_short_name,
                locality: meeting.location,
                country: meeting.country_name,
                type: meeting.circuit_type,
                image: meeting.circuit_image,
                infoUrl: meeting.circuit_info_url,
                grandPrix: meeting.meeting_name,
                season,
            });
        }
    }

    return [...circuits.values()];
}
