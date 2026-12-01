
import { getSeasonCalendar } from './f1Api.js';

export async function getSeasonCircuits(
    season = new Date().getFullYear(),
) {
    const calendar = await getSeasonCalendar(season);

    const circuits = new Map();

    for (const race of calendar) {
        const key = race.circuit;

        if (!circuits.has(key)) {
            circuits.set(key, {
                name: race.circuit,
                locality: race.locality,
                country: race.country,
                grandPrix: race.name,
                round: race.round,
                season,
                url: race.url,
            });
        }
    }

    return [...circuits.values()];
}
