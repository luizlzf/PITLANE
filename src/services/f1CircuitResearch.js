
import { query } from '../database/database.js';

function decodeHtml(value) {
    return value
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>');
}

function cleanText(value) {
    return decodeHtml(value)
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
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
        let url = decodeHtml(match[1]);

        if (url.includes('uddg=')) {
            try {
                url = new URL(url, 'https://duckduckgo.com')
                    .searchParams.get('uddg') || url;
            } catch {}
        }

        if (
            url.startsWith('https://www.formula1.com/')
            && url.includes('/en/latest/article/')
            && url.includes('circuit-guide')
        ) {
            return url;
        }
    }

    return null;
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
        /Lap record:\s*([\dms. ]+?)\s*[-–]\s*(.+?)\s*\((\d{4})\)/i,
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

    const searchUrl =
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(term)}`;

    const searchResponse = await fetch(searchUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; PITLANEF1/1.0)',
            'Accept': 'text/html',
        },
        signal: AbortSignal.timeout(20000),
    });

    if (!searchResponse.ok) {
        throw new Error(`Pesquisa HTTP ${searchResponse.status}`);
    }

    const searchHtml = await searchResponse.text();
    const guideUrl = extractGuideUrl(searchHtml);

    if (!guideUrl) {
        throw new Error('Guia oficial não encontrado na pesquisa.');
    }

    const guideResponse = await fetch(guideUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; PITLANEF1/1.0)',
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
                    circuit_key, season, circuit_name,
                    length_km, corners, race_laps,
                    record_time, record_driver, record_year,
                    source_url, fetched_at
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
                `[PITLANE F1] Falha em ${circuit.name}: ${error.message}`,
            );
        }

        await new Promise((resolve) => setTimeout(resolve, 1500));
    }

    console.log(
        `[PITLANE F1] Pesquisa concluída: ${updated} atualizados; ${failed} falharam.`,
    );

    return { updated, failed };
}
