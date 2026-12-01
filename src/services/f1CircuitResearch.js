import { query } from '../database/database.js';

const SEARCH_URL = 'https://www.google.com/search?q=';

function cleanText(value) {
    return value
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractStatistics(html) {
    const text = cleanText(html);

    const length = text.match(
        /Circuit length:\s*([\d.,]+)\s*km/i,
    );

    const corners = text.match(
        /Number of turns:\s*(\d+)/i,
    );

    const laps = text.match(
        /Number of laps:\s*(\d+)/i,
    );

    const record = text.match(
        /Lap record:\s*([\d:m.\s]+?)\s*[-–]\s*([A-Za-z .'-]+?)\s*\((\d{4})\)/i,
    );

    if (!length || !corners || !laps) {
        return null;
    }

    return {
        length: Number(length[1].replace(',', '.')),
        corners: Number(corners[1]),
        laps: Number(laps[1]),
        recordTime: record?.[1]?.trim() || null,
        recordDriver: record?.[2]?.trim() || null,
        recordYear: record ? Number(record[3]) : null,
    };
}

async function searchCircuitGuide(circuit) {
    const term = `${circuit.name} Formula 1 circuit guide key statistics`;

    const response = await fetch(
        `${SEARCH_URL}${encodeURIComponent(term)}`,
        {
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'Accept': 'text/html',
            },
            signal: AbortSignal.timeout(20000),
        },
    );

    if (!response.ok) {
        throw new Error(`Pesquisa HTTP ${response.status}`);
    }

    const html = await response.text();

    const links = [
        ...html.matchAll(
            /https:\/\/www\.formula1\.com\/en\/latest\/article\/[^"& ]+/g,
        ),
    ];

    const guideUrl = links
        .map((match) => match[0].replace(/&amp;/g, '&'))
        .find((url) => url.includes('circuit-guide'));

    if (!guideUrl) {
        throw new Error('Guia oficial não encontrado.');
    }

    const guideResponse = await fetch(guideUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0',
            'Accept': 'text/html',
        },
        signal: AbortSignal.timeout(20000),
    });

    if (!guideResponse.ok) {
        throw new Error(`Guia HTTP ${guideResponse.status}`);
    }

    const guideHtml = await guideResponse.text();
    const statistics = extractStatistics(guideHtml);

    if (!statistics) {
        throw new Error('Estatísticas não identificadas no guia.');
    }

    return {
        ...statistics,
        sourceUrl: guideUrl,
    };
}

export async function updateCircuitResearch(circuits, season) {
    let updated = 0;
    let failed = 0;

    for (const circuit of circuits) {
        try {
            const data = await searchCircuitGuide(circuit);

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
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW())
                ON CONFLICT (circuit_key, season)
                DO UPDATE SET
                    circuit_name = EXCLUDED.circuit_name,
                    length_km = EXCLUDED.length_km,
                    corners = EXCLUDED.corners,
                    race_laps = EXCLUDED.race_laps,
                    record_time = EXCLUDED.record_time,
                    record_driver = EXCLUDED.record_driver,
                    record_year = EXCLUDED.record_year,
                    source_url = EXCLUDED.source_url,
                    fetched_at = NOW()`,
                [
                    String(circuit.circuitKey),
                    season,
                    circuit.name,
                    data.length,
                    data.corners,
                    data.laps,
                    data.recordTime,
                    data.recordDriver,
                    data.recordYear,
                    data.sourceUrl,
                ],
            );

            updated++;
            console.log(
                `[PITLANE F1] Dados atualizados: ${circuit.name}`,
            );
        } catch (error) {
            failed++;
            console.error(
                `[PITLANE F1] Falha em ${circuit.name}:`,
                error.message,
            );
        }

        await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    console.log(
        `[PITLANE F1] Pesquisa concluída: ${updated} atualizados; ${failed} falharam.`,
    );

    return { updated, failed };
              }
