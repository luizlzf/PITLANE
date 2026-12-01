
import { query } from '../database/database.js';
import { getCircuitDetails } from './f1Circuits.js';
import { updateCircuitResearch } from './f1CircuitResearch.js';

const UPDATE_INTERVAL = 7 * 24 * 60 * 60 * 1000;
const FRESH_DAYS = 7;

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

        const freshRecords = await query(
            `SELECT circuit_key
             FROM formula1_circuit_data
             WHERE season = $1
             AND fetched_at >= NOW() - ($2 * INTERVAL '1 day')`,
            [season, FRESH_DAYS],
        );

        const freshKeys = new Set(
            freshRecords.rows.map((row) => row.circuit_key),
        );

        const outdatedCircuits = circuits.filter(
            (circuit) =>
                !freshKeys.has(String(circuit.circuitKey)),
        );

        if (!outdatedCircuits.length) {
            console.log(
                '[PITLANE F1] Todos os dados estão atualizados.',
            );

            return;
        }

        console.log(
            `[PITLANE F1] ${outdatedCircuits.length} circuitos precisam de atualização.`,
        );

        await updateCircuitResearch(outdatedCircuits, season);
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
        '[PITLANE F1] Agendador de autódromos iniciado. Atualização semanal.',
    );

    refreshCircuitData();

    setInterval(
        refreshCircuitData,
        UPDATE_INTERVAL,
    );
}
