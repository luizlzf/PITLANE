
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getCircuitDetails } from './f1Circuits.js';
import { CIRCUIT_DATA } from '../data/circuitData.js';

const CIRCUIT_ALIASES = {
    'Albert Park': 'Albert Park Grand Prix Circuit',
    'Shanghai': 'Shanghai International Circuit',
    'Suzuka': 'Suzuka Circuit',
    'Miami': 'Miami International Autodrome',
    'Gilles-Villeneuve': 'Circuit Gilles Villeneuve',
    'Monaco': 'Circuit de Monaco',
    'Barcelona': 'Circuit de Barcelona-Catalunya',
    'Spielberg': 'Red Bull Ring',
    'Silverstone': 'Silverstone Circuit',
    'Spa-Francorchamps': 'Circuit de Spa-Francorchamps',
    'Hungaroring': 'Hungaroring',
    'Zandvoort': 'Circuit Park Zandvoort',
    'Monza': 'Autodromo Nazionale di Monza',
    'Madring': 'Madring',
    'Baku': 'Baku City Circuit',
    'Sepang': 'Sepang International Circuit',
    'Marina Bay': 'Marina Bay Street Circuit',
    'Austin': 'Circuit of the Americas',
    'Mexico City': 'Autódromo Hermanos Rodríguez',
    'Interlagos': 'Autódromo José Carlos Pace',
    'Las Vegas': 'Las Vegas Strip Street Circuit',
    'Lusail': 'Lusail International Circuit',
    'Yas Marina': 'Yas Marina Circuit',
};

function formatCircuitInfo(circuit) {
    const key = CIRCUIT_ALIASES[circuit.name] || circuit.name;
    const data = CIRCUIT_DATA[key];

    if (!data) {
        return [
            '📏 Extensão: A confirmar',
            '↪️ Curvas: A confirmar',
            '🔄 Voltas: A confirmar',
            '⏱️ Recorde: A confirmar',
        ].join('\n');
    }

    const record = data.lapRecord;

    const recordText = record?.time
        ? `${record.time} — ${record.driver} (${record.year})`
        : 'A confirmar';

    return [
        `📏 **Extensão:** ${data.length ? `${data.length.toFixed(3).replace('.', ',')} km` : 'A confirmar'}`,
        `↪️ **Curvas:** ${data.corners ?? 'A confirmar'}`,
        `🔄 **Voltas:** ${data.laps ?? 'A confirmar'}`,
        `⏱️ **Recorde:** ${recordText}`,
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
         WHERE guild_id = $1
           AND enabled = TRUE`,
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
