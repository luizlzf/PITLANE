
import { query } from '../database/database.js';

const DIRECT_GUIDES = {
    'Monte Carlo':
        'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-circuit-de-monaco.vFsmfGHr6RWyLFtxi58wi',

    'Kuala Lumpur':
        'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-sepang-international-circuit.2KTLvyxBXmwVftSJxmYeZ2',

    'Mexico City':
        'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-autodromo-hermanos-rodriguez.4D4Jzu2UDBia3HHmFa50zv',

    'Las Vegas':
        'https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-las-vegas-strip-circuit.1W9ULMy0aEkvfsJ9tRzItg',
};

const USER_AGENT =
    'Mozilla/5.0 (compatible; PITLANEF1/1.0)';

function decodeHtml(value) {
    return value
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ');
}

function cleanText(value) {
    return decodeHtml(value)
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function fetchPage(url) {
    const response = await fetch(url, {
        headers: {
            'User-Agent': USER_AGENT,
            Accept: 'text/html',
        },
        signal: AbortSignal.timeout(25000),
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    return response.text();
}

function extractGuideUrl(html) {
    const links = [
        ...html.matchAll(
            /class="result__a"[^>]*href="([^"]+)"/gi,
        ),
    ];

    for (const match of links) {
        let url = decodeHtml(match[1]);

        try {
            const parsed = new URL(
                url,
                'https://duckduckgo.com',
            );

            if (parsed.searchParams.has('uddg')) {
                url = parsed.searchParams.get('uddg');
            }
        } catch {
            continue;
        }

        if (
            url.startsWith('https://www.formula1.com/')
            && url.includes('circuit-guide')
        ) {
            return url;
        }
    }

    return null;
}

function extractNumber(text, patterns) {
    for (const pattern of patterns) {
        const match = text.match(pattern);

        if (match) {
            const value = match[1] || match[2];

            if (value) {
                return Number(value.replace(',', '.'));
            }
        }
    }

    return null;
}

function extractRecord(text) {
    const patterns = [
        /Lap record\s*:?\s*([\d:m.]+s?)\s*[-–]\s*([A-Za-z][A-Za-z .'-]+?)\s*\((\d{4})\)/i,
        /Race lap record\s*:?\s*([\d:m.]+s?)\s*[-–]\s*([A-Za-z][A-Za-z .'-]+?)\s*\((\d{4})\)/i,
        /Lap record\s*:?\s*([\d:m.]+s?)\s*([A-Za-z][A-Za-z .'-]+?)\s*\((\d{4})\)/i,
    ];

    for (const pattern of patterns) {
        const match = text.match(pattern);

        if (match) {
            return {
                time: match[1].trim(),
                driver: match[2].trim(),
                year: Number(match[3]),
            };
        }
    }

    return {
        time: null,
        driver: null,
        year: null,
    };
}

function extractStatistics(html) {
    const text = cleanText(html);

    const length = extractNumber(text, [
        /Circuit length\s*:?\s*([\d.,]+)\s*km/i,
        /Track length\s*:?\s*([\d.,]+)\s*km/i,
        /([\d.,]+)\s*km\s*(?:circuit length|track length)/i,
    ]);

    const corners = extractNumber(text, [
        /Number of turns\s*:?\s*(\d+)/i,
        /Number of corners\s*:?\s*(\d+)/i,
        /(\d+)\s+turns/i,
        /(\d+)\s+corners/i,
    ]);

    const laps = extractNumber(text, [
        /Number of laps\s*:?\s*(\d+)/i,
        /Race laps\s*:?\s*(\d+)/i,
        /(\d+)\s+laps/i,
    ]);

    const record = extractRecord(text);

    if (
        !Number.isFinite(length)
        || !Number.isFinite(corners)
        || !Number.isFinite(laps)
    ) {
        throw new Error(
            'Estatísticas incompletas na página oficial.',
        );
    }

    return {
        length,
        corners,
        laps,
        recordTime: record.time,
        recordDriver: record.driver,
        recordYear: record.year,
    };
}

async function searchCircuitGuide(circuit) {
    let guideUrl = DIRECT_GUIDES[circuit.name];

    if (!guideUrl) {
        const searchTerm =
            `${circuit.name} Formula 1 official circuit guide statistics`;

        const searchUrl =
            `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchTerm)}`;

        const searchHtml = await fetchPage(searchUrl);

        guideUrl = extractGuideUrl(searchHtml);
    }

    if (!guideUrl) {
        throw new Error('Guia oficial não encontrado.');
    }

    const guideHtml = await fetchPage(guideUrl);
    const statistics = extractStatistics(guideHtml);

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
                `[PITLANE F1] Falha em ${circuit.name}: ${error.message}`,
            );
        }

        await new Promise((resolve) =>
            setTimeout(resolve, 1500),
        );
    }

    console.log(
        `[PITLANE F1] Pesquisa concluída: ${updated} atualizados; ${failed} falharam.`,
    );

    return { updated, failed };
}
