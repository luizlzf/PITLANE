
import { query } from '../database/database.js';

const OPENF1_API = 'https://api.openf1.org/v1';
const USER_AGENT = 'PITLANE-F1/1.0';
const MAX_ATTEMPTS = 4;

const sleep = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url) {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        const response = await fetch(url, {
            headers: {
                Accept: 'application/json',
                'User-Agent': USER_AGENT,
            },
            signal: AbortSignal.timeout(25000),
        });

        if (response.status === 429) {
            const retryAfter = Number(
                response.headers.get('retry-after'),
            );

            const delay = Number.isFinite(retryAfter) && retryAfter > 0
                ? retryAfter * 1000
                : attempt * 15000;

            if (attempt === MAX_ATTEMPTS) {
                throw new Error('HTTP 429: limite de requisições.');
            }

            console.log(
                `[PITLANE F1] Limite atingido. Nova tentativa em ${Math.ceil(delay / 1000)} segundos.`,
            );

            await sleep(delay);
            continue;
        }

        if (response.status === 404) {
            const error = new Error('HTTP 404: dados não encontrados.');
            error.status = 404;
            throw error;
        }

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        return response.json();
    }

    throw new Error('Não foi possível consultar a fonte.');
}

async function fetchCircuitGeometry(circuit) {
    if (!circuit.infoUrl) {
        return {
            corners: null,
            sourceUrl: null,
            available: false,
        };
    }

    try {
        const data = await fetchJson(circuit.infoUrl);

        if (!Array.isArray(data.corners)) {
            return {
                corners: null,
                sourceUrl: circuit.infoUrl,
                available: false,
            };
        }

        const corners = data.corners.filter(
            (corner) =>
                Number.isFinite(Number(corner.number))
                && Number(corner.number) > 0,
        );

        return {
            corners: corners.length || null,
            sourceUrl: circuit.infoUrl,
            available: corners.length > 0,
        };
    } catch (error) {
        if (error.status === 404) {
            console.log(
                `[PITLANE F1] Geometria indisponível para ${circuit.name}. Tentando obter os demais dados.`,
            );

            return {
                corners: null,
                sourceUrl: circuit.infoUrl,
                available: false,
            };
        }

        throw error;
    }
}

async function fetchRaceSessions(circuit, season) {
    const meetings = await fetchJson(
        `${OPENF1_API}/meetings?year=${season}&circuit_key=${circuit.circuitKey}`,
    );

    const sessions = [];

    for (const meeting of meetings) {
        const items = await fetchJson(
            `${OPENF1_API}/sessions?meeting_key=${meeting.meeting_key}`,
        );

        sessions.push(
            ...items.filter(
                (session) => session.session_name === 'Race',
            ),
        );
    }

    return sessions;
}

function formatLapTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = (seconds - minutes * 60).toFixed(3);

    return `${minutes}:${remainder.padStart(6, '0')}`;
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
            (item) =>
                item.driver_number === fastestLap.driver_number,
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

export async function updateCircuitResearch(circuits, season) {
    let updated = 0;
    let partial = 0;
    let failed = 0;

    for (const circuit of circuits) {
        try {
            console.log(
                `[PITLANE F1] Consultando: ${circuit.name}`,
            );

            const geometry = await fetchCircuitGeometry(circuit);

            const raceData = await fetchRaceStatistics(
                circuit,
                season,
            );

            const complete = geometry.available;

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
                VALUES (
                    $1,$2,$3,$4,$5,$6,$7,$8,$9,
                    CASE WHEN $10 THEN NOW()
                    ELSE NOW() - INTERVAL '8 days' END
                )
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
                    source_url = COALESCE(
                        EXCLUDED.source_url,
                        formula1_circuit_data.source_url
                    ),
                    fetched_at = CASE
                        WHEN $10 THEN NOW()
                        ELSE formula1_circuit_data.fetched_at
                    END`,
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
                    complete,
                ],
            );

            if (complete) {
                updated++;

                console.log(
                    `[PITLANE F1] Dados atualizados: ${circuit.name}`,
                );
            } else {
                partial++;

                console.log(
                    `[PITLANE F1] Dados parciais salvos: ${circuit.name}. Geometria pendente.`,
                );
            }
        } catch (error) {
            failed++;

            console.error(
                `[PITLANE F1] Falha em ${circuit.name}: ${error.message}`,
            );
        }

        await sleep(5000);
    }

    console.log(
        `[PITLANE F1] Pesquisa concluída: ${updated} completos; ${partial} parciais; ${failed} falharam.`,
    );

    return { updated, partial, failed };
}
