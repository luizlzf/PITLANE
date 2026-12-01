import { query } from '../database/database.js';

const OPENF1_API = 'https://api.openf1.org/v1';

const USER_AGENT = 'PITLANE-F1/1.0';

async function fetchJson(url) {
    const response = await fetch(url, {
        headers: {
            Accept: 'application/json',
            'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${url}`);
    }

    return response.json();
}

function getCircuitInfoUrl(circuit) {
    return (
        circuit.infoUrl
        || `https://api.multiviewer.app/api/v1/circuits/${circuit.circuitKey}/${circuit.season}`
    );
}

async function fetchCircuitGeometry(circuit) {
    const url = getCircuitInfoUrl(circuit);
    const data = await fetchJson(url);

    if (!data || typeof data !== 'object') {
        throw new Error('Resposta inválida da MultiViewer.');
    }

    const corners = Array.isArray(data.corners)
        ? data.corners.length
        : null;

    return {
        corners,
        sourceUrl: url,
    };
}

async function fetchRaceSessions(circuit, season) {
    const meetings = await fetchJson(
        `${OPENF1_API}/meetings?year=${season}&circuit_key=${circuit.circuitKey}`,
    );

    if (!meetings.length) return [];

    const meetingKeys = [
        ...new Set(meetings.map((meeting) => meeting.meeting_key)),
    ];

    const sessions = [];

    for (const meetingKey of meetingKeys) {
        const meetingSessions = await fetchJson(
            `${OPENF1_API}/sessions?meeting_key=${meetingKey}`,
        );

        sessions.push(
            ...meetingSessions.filter(
                (session) => session.session_name === 'Race',
            ),
        );
    }

    return sessions;
}

async function fetchRaceStatistics(circuit, season) {
    const sessions = await fetchRaceSessions(circuit, season);

    for (const session of sessions.reverse()) {
        const laps = await fetchJson(
            `${OPENF1_API}/laps?session_key=${session.session_key}`,
        );

        const validLaps = laps.filter(
            (lap) =>
                Number.isFinite(lap.lap_duration)
                && lap.lap_duration > 0
                && !lap.is_pit_out_lap,
        );

        if (!validLaps.length) continue;

        const fastestLap = validLaps.reduce(
            (best, lap) =>
                lap.lap_duration < best.lap_duration ? lap : best,
        );

        const drivers = await fetchJson(
            `${OPENF1_API}/drivers?session_key=${session.session_key}`,
        );

        const driver = drivers.find(
            (item) => item.driver_number === fastestLap.driver_number,
        );

        const raceLaps = Math.max(
            ...laps.map((lap) => lap.lap_number || 0),
        );

        return {
            raceLaps: raceLaps || null,
            recordTime: formatLapTime(fastestLap.lap_duration),
            recordDriver: driver?.full_name || null,
            recordYear: season,
        };
    }

    return {
        raceLaps: null,
        recordTime: null,
        recordDriver: null,
        recordYear: null,
    };
}

function formatLapTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds - minutes * 60).toFixed(3);

    return `${minutes}:${remainder.padStart(6, '0')}`;
}

export async function updateCircuitResearch(circuits, season) {
    let updated = 0;
    let failed = 0;

    for (const circuit of circuits) {
        try {
            const geometry = await fetchCircuitGeometry(circuit);

            const raceData = await fetchRaceStatistics(
                circuit,
                season,
            );

            await query(
                `INSERT INTO formula1_circuit_data (
                    circuit_key,
                    season,
                    circuit_name,
                    corners,
                    race_laps,
                    record_time,
                    record_driver,
                    record_year,
                    source_url,
                    fetched_at
                )
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
                ON CONFLICT (circuit_key, season)
                DO UPDATE SET
                    circuit_name = EXCLUDED.circuit_name,
                    corners = COALESCE(
                        EXCLUDED.corners,
                        formula1_circuit_data.corners
                    ),
                    race_laps = COALESCE(
                        EXCLUDED.race_laps,
                        formula1_circuit_data.race_laps
                    ),
                    record_time = COALESCE(
                        EXCLUDED.record_time,
                        formula1_circuit_data.record_time
                    ),
                    record_driver = COALESCE(
                        EXCLUDED.record_driver,
                        formula1_circuit_data.record_driver
                    ),
                    record_year = COALESCE(
                        EXCLUDED.record_year,
                        formula1_circuit_data.record_year
                    ),
                    source_url = EXCLUDED.source_url,
                    fetched_at = NOW()`,
                [
                    String(circuit.circuitKey),
                    season,
                    circuit.name,
                    geometry.corners,
                    raceData.raceLaps,
                    raceData.recordTime,
                    raceData.recordDriver,
                    raceData.recordYear,
                    geometry.sourceUrl,
                ],
            );

            updated++;

            console.log(
                `[PITLANE F1] Dados consultados: ${circuit.name}`,
            );
        } catch (error) {
            failed++;

            console.error(
                `[PITLANE F1] Falha em ${circuit.name}: ${error.message}`,
            );
        }

        await new Promise((resolve) =>
            setTimeout(resolve, 1200),
        );
    }

    console.log(
        `[PITLANE F1] Pesquisa concluída: ${updated} atualizados; ${failed} falharam.`,
    );

    return { updated, failed };
}
