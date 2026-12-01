
import { query } from '../database/database.js';

const OPENF1_API = 'https://api.openf1.org/v1';

const USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';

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

        if (response.status === 429 || response.status >= 500) {
            if (attempt === 4) {
                throw new Error(`HTTP ${response.status}`);
            }

            const retryAfter = Number(
                response.headers.get('retry-after'),
            );

            await sleep(
                retryAfter > 0
                    ? retryAfter * 1000
                    : attempt * 10000,
            );

            continue;
        }

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        return response;
    }

    throw new Error('Falha ao acessar a fonte.');
}

async function fetchText(url) {
    const response = await fetchUrl(url, 'text/html,application/xml');
    return response.text();
}

async function fetchJson(url) {
    const response = await fetchUrl(url, 'application/json');
    return response.json();
}

function decodeHtml(value) {
    return value
        .replace(/&nbsp;|&#160;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#(\d+);/g, (_, n) =>
            String.fromCodePoint(Number(n)),
        );
}

function cleanHtml(html) {
    return decodeHtml(
        html
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\\u003c/gi, '<')
            .replace(/\\u003e/gi, '>'),
    )
        .replace(/\s+/g, ' ')
        .trim();
}

function extractLinks(html, baseUrl) {
    const links = [];

    const patterns = [
        /<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi,
        /<link\b[^>]*href=["']([^"']+)["'][^>]*>/gi,
    ];

    for (const pattern of patterns) {
        for (const match of html.matchAll(pattern)) {
            try {
                let url = new URL(
                    decodeHtml(match[1]),
                    baseUrl,
                );

                if (url.hostname.includes('duckduckgo.com')) {
                    const redirect = url.searchParams.get('uddg');

                    if (redirect) {
                        url = new URL(redirect);
                    }
                }

                if (
                    url.hostname === 'www.formula1.com'
                    && url.pathname.includes('/circuit-guide')
                ) {
                    links.push(url.href);
                }
            } catch {
                continue;
            }
        }
    }

    return [...new Set(links)];
}

async function searchDuckDuckGo(circuit) {
    const terms = [
        circuit.name,
        circuit.grandPrix,
        'Formula 1 circuit guide statistics',
    ].filter(Boolean).join(' ');

    const url =
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(terms)}`;

    const html = await fetchText(url);

    return extractLinks(html, 'https://duckduckgo.com');
}

async function searchBing(circuit) {
    const terms = [
        circuit.name,
        circuit.grandPrix,
        'Formula 1 official circuit guide',
    ].filter(Boolean).join(' ');

    const url =
        `https://www.bing.com/search?format=rss&q=${encodeURIComponent(terms)}`;

    const xml = await fetchText(url);

    const links = [];

    for (const match of xml.matchAll(
        /<link>(https?:\/\/www\.formula1\.com\/[^<]+)<\/link>/gi,
    )) {
        const link = decodeHtml(match[1]);

        if (link.includes('/circuit-guide')) {
            links.push(link);
        }
    }

    return links;
}

async function findOfficialGuide(circuit) {
    const searchers = [
        searchDuckDuckGo,
        searchBing,
    ];

    for (const searcher of searchers) {
        try {
            const links = await searcher(circuit);

            if (links.length) {
                return links[0];
            }
        } catch (error) {
            console.log(
                `[PITLANE F1] Busca alternativa falhou para ${circuit.name}: ${error.message}`,
            );
        }

        await sleep(1500);
    }

    throw new Error('Guia oficial da F1 não encontrado.');
}

function extractNumber(text, patterns) {
    for (const pattern of patterns) {
        const match = text.match(pattern);

        if (match) {
            const value = Number(
                match[1].replace(',', '.'),
            );

            if (Number.isFinite(value) && value > 0) {
                return value;
            }
        }
    }

    return null;
}

function extractRecord(text) {
    const patterns = [
        /Lap record\s*:?\s*(\d+m\s*\d{1,2}\.\d{3}s?)\s*[–—-]\s*([A-Za-zÀ-ÿ .'-]+?)\s*\((\d{4})\)/i,
        /Lap record\s*:?\s*(\d+:\d{2}\.\d{3})\s*[–—-]\s*([A-Za-zÀ-ÿ .'-]+?)\s*\((\d{4})\)/i,
    ];

    for (const pattern of patterns) {
        const match = text.match(pattern);

        if (match) {
            return {
                time: match[1].replace(/\s+/g, ''),
                driver: match[2].trim(),
                year: Number(match[3]),
            };
        }
    }

    return null;
}

function extractOfficialStatistics(html) {
    const text = cleanHtml(html);

    const length = extractNumber(text, [
        /Circuit length\s*:?\s*([\d.,]+)\s*km/i,
    ]);

    const corners = extractNumber(text, [
        /Number of turns\s*:?\s*(\d+)/i,
        /Number of corners\s*:?\s*(\d+)/i,
    ]);

    const laps = extractNumber(text, [
        /Number of laps\s*:?\s*(\d+)/i,
    ]);

    const record = extractRecord(text);

    return {
        length,
        corners,
        laps,
        recordTime: record?.time || null,
        recordDriver: record?.driver || null,
        recordYear: record?.year || null,
    };
}

async function fetchOfficialStatistics(circuit) {
    const guideUrl = await findOfficialGuide(circuit);
    const html = await fetchText(guideUrl);

    return {
        ...extractOfficialStatistics(html),
        sourceUrl: guideUrl,
    };
}

async function fetchCorners(circuit) {
    if (!circuit.infoUrl) return null;

    try {
        const data = await fetchJson(circuit.infoUrl);

        if (!Array.isArray(data.corners)) {
            return null;
        }

        const numbers = data.corners
            .map((corner) => Number(corner.number))
            .filter((number) =>
                Number.isFinite(number) && number > 0,
            );

        return numbers.length
            ? Math.max(...numbers)
            : null;
    } catch (error) {
        console.log(
            `[PITLANE F1] Geometria indisponível em ${circuit.name}: ${error.message}`,
        );

        return null;
    }
}

async function fetchRaceLaps(circuit, season) {
    try {
        const meetings = await fetchJson(
            `${OPENF1_API}/meetings?year=${season}&circuit_key=${circuit.circuitKey}`,
        );

        for (const meeting of meetings) {
            const sessions = await fetchJson(
                `${OPENF1_API}/sessions?meeting_key=${meeting.meeting_key}`,
            );

            const race = sessions.find(
                (session) => session.session_name === 'Race',
            );

            if (!race) continue;

            const laps = await fetchJson(
                `${OPENF1_API}/laps?session_key=${race.session_key}`,
            );

            if (laps.length) {
                return Math.max(
                    ...laps.map((lap) =>
                        Number(lap.lap_number) || 0,
                    ),
                ) || null;
            }
        }
    } catch (error) {
        console.log(
            `[PITLANE F1] Voltas indisponíveis em ${circuit.name}: ${error.message}`,
        );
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
                `[PITLANE F1] Pesquisando: ${circuit.name}`,
            );

            let official = {
                length: null,
                corners: null,
                laps: null,
                recordTime: null,
                recordDriver: null,
                recordYear: null,
                sourceUrl: null,
            };

            try {
                official = await fetchOfficialStatistics(circuit);
            } catch (error) {
                console.log(
                    `[PITLANE F1] Fonte oficial indisponível em ${circuit.name}: ${error.message}`,
                );
            }

            const corners =
                official.corners || await fetchCorners(circuit);

            const laps =
                official.laps || await fetchRaceLaps(circuit, season);

            const complete = Boolean(
                official.length
                && corners
                && laps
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
                VALUES (
                    $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
                    NOW()
                )
                ON CONFLICT (circuit_key, season)
                DO UPDATE SET
                    circuit_name = EXCLUDED.circuit_name,
                    length_km = COALESCE(
                        EXCLUDED.length_km,
                        formula1_circuit_data.length_km
                    ),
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
                    fetched_at = NOW()`,
                [
                    String(circuit.circuitKey),
                    season,
                    circuit.name,
                    official.length,
                    corners,
                    laps,
                    official.recordTime,
                    official.recordDriver,
                    official.recordYear,
                    official.sourceUrl,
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
                    `[PITLANE F1] Dados parciais: ${circuit.name} | Extensão: ${official.length ?? '—'} | Curvas: ${corners ?? '—'} | Voltas: ${laps ?? '—'} | Recorde: ${official.recordTime ?? '—'}`,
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
