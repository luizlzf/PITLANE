
import { query } from '../database/database.js';

const OPENF1_API = 'https://api.openf1.org/v1';
const USER_AGENT = 'Mozilla/5.0 (compatible; PITLANEF1/1.0)';

const sleep = (ms) =>
    new Promise((resolve) => setTimeout(resolve, ms));

async function fetchUrl(url, accept = '*/*') {
    for (let attempt = 1; attempt <= 4; attempt++) {
        const response = await fetch(url, {
            headers: {
                Accept: accept,
                'User-Agent': USER_AGENT,
            },
            signal: AbortSignal.timeout(25000),
        });

        if (response.status === 429) {
            if (attempt === 4) {
                throw new Error('Limite de requisições atingido.');
            }

            const retry = Number(response.headers.get('retry-after'));
            await sleep(retry > 0 ? retry * 1000 : attempt * 15000);
            continue;
        }

        if (!response.ok) {
            const error = new Error(`HTTP ${response.status}`);
            error.status = response.status;
            throw error;
        }

        return response;
    }

    throw new Error('Não foi possível acessar a fonte.');
}

async function fetchJson(url) {
    const response = await fetchUrl(url, 'application/json');
    return response.json();
}

async function fetchText(url) {
    const response = await fetchUrl(url, 'text/html');
    return response.text();
}

function cleanText(html) {
    return html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function extractGuideUrl(html) {
    const links = [
        ...html.matchAll(
            /class="result__a"[^>]*href="([^"]+)"/gi,
        ),
    ];

    for (const match of links) {
        try {
            let url = new URL(
                match[1].replace(/&amp;/g, '&'),
                'https://duckduckgo.com',
            );

            if (url.searchParams.has('uddg')) {
                url = new URL(url.searchParams.get('uddg'));
            }

            if (
                url.hostname === 'www.formula1.com'
                && url.pathname.includes('circuit-guide')
            ) {
                return url.href;
            }
        } catch {
            continue;
        }
    }

    return null;
}

async function findOfficialGuide(circuit) {
    const search = [
        circuit.name,
        circuit.grandPrix,
        'Formula 1 official circuit guide statistics',
    ].filter(Boolean).join(' ');

    const url =
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(search)}`;

    const html = await fetchText(url);
    const guideUrl = extractGuideUrl(html);

    if (!guideUrl) {
        throw new Error('Guia oficial da F1 não encontrado.');
    }

    return guideUrl;
}

function extractOfficialStatistics(text) {
    const length = text.match(
        /Circuit length\s*:?\s*([\d.,]+)\s*km/i,
    );

    const turns = text.match(
        /Number of turns\s*:?\s*(\d+)/i,
    );

    const laps = text.match(
        /Number of laps\s*:?\s*(\d+)/i,
    );

    const record = text.match(
        /Lap record\s*:?\s*([\d:m.]+s?)\s*[–-]\s*([A-Za-zÀ-ÿ .'-]+?)\s*\((\d{4})\)/i,
    );

    return {
        length: length
            ? Number(length[1].replace(',', '.'))
            : null,
        corners: turns ? Number(turns[1]) : null,
        laps: laps ? Number(laps[1]) : null,
        recordTime: record ? record[1].trim() : null,
        recordDriver: record ? record[2].trim() : null,
        recordYear: record ? Number(record[3]) : null,
    };
}

async function fetchOfficialStatistics(circuit) {
    const guideUrl = await findOfficialGuide(circuit);
    const html = await fetchText(guideUrl);
    const text = cleanText(html);

    const statistics = extractOfficialStatistics(text);

    return {
        ...statistics,
        sourceUrl: guideUrl,
    };
}

async function fetchCorners(circuit) {
    if (!circuit.infoUrl) return null;

    try {
        const data = await fetchJson(circuit.infoUrl);

        if (!Array.isArray(data.corners)) return null;

        return data.corners.filter(
            (corner) =>
                Number.isFinite(Number(corner.number))
                && Number(corner.number) > 0,
        ).length || null;
    } catch (error) {
        console.log(
            `[PITLANE F1] Geometria indisponível em ${circuit.name}: ${error.message}`,
        );

        return null;
    }
}

async function fetchRaceLaps(circuit, season) {
    const meetings = await fetchJson(
        `${OPENF1_API}/meetings?year=${season}&circuit_key=${circuit.circuitKey}`,
    );

    for (const meeting of meetings) {
        const sessions = await fetchJson(
            `${OPENF1_API}/sessions?meeting_key=${meeting.meeting_key}`,
        );

        const races = sessions.filter(
            (session) => session.session_name === 'Race',
        );

        for (const race of races) {
            const laps = await fetchJson(
                `${OPENF1_API}/laps?session_key=${race.session_key}`,
            );

            if (laps.length) {
                return Math.max(
                    ...laps.map((lap) => lap.lap_number || 0),
                ) || null;
            }
        }
    }

    return null;
}

export async function updateCircuitResearch(circuits, season) {
    let updated = 0;
    let partial = 0;
    let failed = 0;

    for (const circuit of circuits) {
        try {
            console.log(
                `[PITLANE F1] Pesquisando dados oficiais: ${circuit.name}`,
            );

            const [official, corners, raceLaps] = await Promise.all([
                fetchOfficialStatistics(circuit),
                fetchCorners(circuit),
                fetchRaceLaps(circuit, season),
            ]);

            const finalCorners = official.corners || corners;
            const finalLaps = official.laps || raceLaps;

            const complete = Boolean(
                official.length
                && finalCorners
                && finalLaps
                && official.recordTime
                && official.recordDriver
                && official.recordYear,
            );

            await query(
                `INSERT INTO formula1_circuit_data (
                    circuit_key,
                    season,
                    circuit_name,
                    length_km,
                    corners,
                    race_laps,
                    record_time,
                    record_driver,
                    record_year,
                    source_url,
                    fetched_at
                )
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
                    CASE WHEN $11 THEN NOW()
                    ELSE NOW() - INTERVAL '8 days' END)
                ON CONFLICT (circuit_key, season)
                DO UPDATE SET
                    circuit_name = EXCLUDED.circuit_name,
                    length_km = COALESCE(EXCLUDED.length_km,
                        formula1_circuit_data.length_km),
                    corners = COALESCE(EXCLUDED.corners,
                        formula1_circuit_data.corners),
                    race_laps = COALESCE(EXCLUDED.race_laps,
                        formula1_circuit_data.race_laps),
                    record_time = COALESCE(EXCLUDED.record_time,
                        formula1_circuit_data.record_time),
                    record_driver = COALESCE(EXCLUDED.record_driver,
                        formula1_circuit_data.record_driver),
                    record_year = COALESCE(EXCLUDED.record_year,
                        formula1_circuit_data.record_year),
                    source_url = COALESCE(EXCLUDED.source_url,
                        formula1_circuit_data.source_url),
                    fetched_at = CASE WHEN $11 THEN NOW()
                        ELSE formula1_circuit_data.fetched_at END`,
                [
                    String(circuit.circuitKey),
                    season,
                    circuit.name,
                    official.length,
                    finalCorners,
                    finalLaps,
                    official.recordTime,
                    official.recordDriver,
                    official.recordYear,
                    official.sourceUrl,
                    complete,
                ],
            );

            if (complete) {
                updated++;
                console.log(
                    `[PITLANE F1] Dados completos: ${circuit.name}`,
                );
            } else {
                partial++;
                console.log(
                    `[PITLANE F1] Dados parciais: ${circuit.name}`,
                );
            }
        } catch (error) {
            failed++;
            console.error(
                `[PITLANE F1] Falha em ${circuit.name}: ${error.message}`,
            );
        }

        await sleep(3000);
    }

    console.log(
        `[PITLANE F1] Pesquisa concluída: ${updated} completos; ${partial} parciais; ${failed} falharam.`,
    );

    return { updated, partial, failed };
}
