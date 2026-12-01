
import { query } from '../database/database.js';
import { getCircuitDetails } from './f1Circuits.js';
import { updateCircuitResearch } from './f1CircuitResearch.js';

const UPDATE_INTERVAL = 24 * 60 * 60 * 1000;
const COMPLETE_FRESH_DAYS = 7;
const PARTIAL_RETRY_HOURS = 24;

let running = false;
let started = false;

async function refreshCircuitData() {
    if (running) return;

    running = true;

    try {
        const season = new Date().getFullYear();

        console.log(
            '[PITLANE F1] Verificando dados dos autódromos...',
        );

        const circuits = await getCircuitDetails(season);

        const result = await query(
            `SELECT
                circuit_key,
                length_km,
                corners,
                race_laps,
                record_time,
                record_driver,
                record_year,
                fetched_at
             FROM formula1_circuit_data
             WHERE season = $1`,
            [season],
        );

        const records = new Map(
            result.rows.map((row) => [
                String(row.circuit_key),
                row,
            ]),
        );

        const now = Date.now();

        const outdatedCircuits = circuits.filter((circuit) => {
            const record = records.get(
                String(circuit.circuitKey),
            );

            // Circuito ainda não pesquisado.
            if (!record) return true;

            const complete = Boolean(
                record.length_km
                && record.corners
                && record.race_laps
                && record.record_time
                && record.record_driver
                && record.record_year,
            );

            const fetchedAt = record.fetched_at
                ? new Date(record.fetched_at).getTime()
                : 0;

            const ageHours =
                (now - fetchedAt) / (60 * 60 * 1000);

            const ageDays = ageHours / 24;

            // Dados incompletos: tentar novamente após 24 horas.
            if (!complete) {
                return ageHours >= PARTIAL_RETRY_HOURS;
            }

            // Dados completos: atualizar após 7 dias.
            return ageDays >= COMPLETE_FRESH_DAYS;
        });

        const completeCount = circuits.filter((circuit) => {
            const record = records.get(
                String(circuit.circuitKey),
            );

            return Boolean(
                record?.length_km
                && record?.corners
                && record?.race_laps
                && record?.record_time
                && record?.record_driver
                && record?.record_year,
            );
        }).length;

        console.log(
            `[PITLANE F1] ${completeCount}/${circuits.length} circuitos com dados completos.`,
        );

        if (!outdatedCircuits.length) {
            console.log(
                '[PITLANE F1] Nenhum circuito precisa de atualização neste momento.',
            );

            return;
        }

        console.log(
            `[PITLANE F1] ${outdatedCircuits.length} circuitos precisam de atualização.`,
        );

        await updateCircuitResearch(
            outdatedCircuits,
            season,
        );
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro na atualização automática dos autódromos:',
            error,
        );
    } finally {
        running = false;
    }
}

export function startCircuitDataScheduler() {
    if (started) return;

    started = true;

    console.log(
        '[PITLANE F1] Agendador de autódromos iniciado. Verificação diária.',
    );

    refreshCircuitData();

    setInterval(
        refreshCircuitData,
        UPDATE_INTERVAL,
    );
}
