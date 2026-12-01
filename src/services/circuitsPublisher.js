
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getCircuitDetails } from './f1Circuits.js';
import { CIRCUIT_DATA } from '../data/circuitData.js';

const ALIASES = {
    'Albert Park': 'Albert Park Grand Prix Circuit',
    'Australian Grand Prix': 'Albert Park Grand Prix Circuit',
    'Shanghai': 'Shanghai International Circuit',
    'Chinese Grand Prix': 'Shanghai International Circuit',
    'Suzuka': 'Suzuka Circuit',
    'Japanese Grand Prix': 'Suzuka Circuit',
    'Miami': 'Miami International Autodrome',
    'Miami Grand Prix': 'Miami International Autodrome',
    'Gilles-Villeneuve': 'Circuit Gilles Villeneuve',
    'Canadian Grand Prix': 'Circuit Gilles Villeneuve',
    'Monaco': 'Circuit de Monaco',
    'Monaco Grand Prix': 'Circuit de Monaco',
    'Barcelona': 'Circuit de Barcelona-Catalunya',
    'Spanish Grand Prix': 'Circuit de Barcelona-Catalunya',
    'Spielberg': 'Red Bull Ring',
    'Austrian Grand Prix': 'Red Bull Ring',
    'Silverstone': 'Silverstone Circuit',
    'British Grand Prix': 'Silverstone Circuit',
    'Spa-Francorchamps': 'Circuit de Spa-Francorchamps',
    'Belgian Grand Prix': 'Circuit de Spa-Francorchamps',
    'Hungarian Grand Prix': 'Hungaroring',
    'Zandvoort': 'Circuit Park Zandvoort',
    'Dutch Grand Prix': 'Circuit Park Zandvoort',
    'Monza': 'Autodromo Nazionale di Monza',
    'Italian Grand Prix': 'Autodromo Nazionale di Monza',
    'Madring': 'Madring',
    'Madrid Grand Prix': 'Madring',
    'Baku': 'Baku City Circuit',
    'Azerbaijan Grand Prix': 'Baku City Circuit',
    'Sepang': 'Sepang International Circuit',
    'Bahrain Grand Prix': 'Sepang International Circuit',
    'Marina Bay': 'Marina Bay Street Circuit',
    'Singapore Grand Prix': 'Marina Bay Street Circuit',
    'Austin': 'Circuit of the Americas',
    'United States Grand Prix': 'Circuit of the Americas',
    'Mexico City': 'Autódromo Hermanos Rodríguez',
    'Mexico City Grand Prix': 'Autódromo Hermanos Rodríguez',
    'Interlagos': 'Autódromo José Carlos Pace',
    'Brazilian Grand Prix': 'Autódromo José Carlos Pace',
    'Las Vegas': 'Las Vegas Strip Street Circuit',
    'Las Vegas Grand Prix': 'Las Vegas Strip Street Circuit',
    'Lusail': 'Lusail International Circuit',
    'Qatar Grand Prix': 'Lusail International Circuit',
    'Yas Marina': 'Yas Marina Circuit',
    'Abu Dhabi Grand Prix': 'Yas Marina Circuit',
};

function normalize(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

function findCircuitData(circuit) {
    const names = [
        circuit.name,
        circuit.grandPrix,
    ];

    for (const name of names) {
        if (CIRCUIT_DATA[ALIASES[name] || name]) {
            return CIRCUIT_DATA[ALIASES[name] || name];
        }
    }

    const normalizedData = Object.entries(CIRCUIT_DATA);

    for (const name of names) {
        const target = normalize(name);

        const match = normalizedData.find(([key]) => {
            const normalizedKey = normalize(key);
            return target === normalizedKey
                || target.includes(normalizedKey)
                || normalizedKey.includes(target);
        });

        if (match) return match[1];
    }

    return null;
}

function formatCircuitInfo(circuit) {
    const data = findCircuitData(circuit);

    if (!data) {
        return [
            '📏 **Extensão:** A confirmar',
            '↪️ **Curvas:** A confirmar',
            '🔄 **Voltas:** A confirmar',
            '⏱️ **Recorde:** A confirmar',
        ].join('\n');
    }

    const record = data.lapRecord;

    return [
        `📏 **Extensão:** ${data.length ? `${data.length.toFixed(3).replace('.', ',')} km` : 'A confirmar'}`,
        `↪️ **Curvas:** ${data.corners ?? 'A confirmar'}`,
        `🔄 **Voltas:** ${data.laps ?? 'A confirmar'}`,
        `⏱️ **Recorde:** ${record?.time ? `${record.time} — ${record.driver} (${record.year})` : 'A confirmar'}`,
    ].join('\n');
}

export async function publishSeasonCircuits(
    client,
    guildId,
    season = new Date().getFullYear(),
) {
    const config = await query(
        `SELECT circuits_channel_id
         FROM formula1_guild_config
         WHERE guild_id = $1 AND enabled = TRUE`,
        [guildId],
    );

    const channelId = config.rows[0]?.circuits_channel_id;

    if (!channelId) {
        throw new Error('Canal de autódromos não configurado.');
    }

    const channel = await client.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error('Canal de autódromos inválido.');
    }

    const circuits = await getCircuitDetails(season);

    if (!circuits.length) {
        throw new Error('Nenhum autódromo encontrado.');
    }

    const embeds = circuits.map((circuit, index) =>
        new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle(`${index + 1}. ${circuit.name || 'Autódromo'}`)
            .setDescription([
                `🏁 **${circuit.grandPrix || 'Grande Prêmio'}**`,
                `📍 ${circuit.locality || 'Local não informado'}, ${circuit.country || 'País não informado'}`,
                `🏟️ **Tipo:** ${circuit.type || 'Não informado'}`,
                '',
                formatCircuitInfo(circuit),
            ].join('\n'))
            .setFooter({
                text: `PITLANE F1 • Temporada ${season}`,
            }),
    );

    for (let i = 0; i < embeds.length; i += 10) {
        await channel.send({
            embeds: embeds.slice(i, i + 10),
        });
    }

    return circuits.length;
}
