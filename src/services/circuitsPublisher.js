
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getCircuitDetails } from './f1Circuits.js';

function formatValue(value, suffix = '') {
    if (value === null || value === undefined || value === '') {
        return 'A confirmar';
    }

    return `${value}${suffix}`;
}

function formatCircuitInfo(circuit, data) {
    const length = data?.length_km
        ? `${Number(data.length_km).toFixed(3).replace('.', ',')} km`
        : 'A confirmar';

    const corners = formatValue(data?.corners);
    const laps = formatValue(data?.race_laps);
    const recordTime = formatValue(data?.record_time);
    const recordDriver = formatValue(data?.record_driver);
    const recordYear = formatValue(data?.record_year);

    return [
        '📊 **Dados técnicos**',
        `📏 **Extensão:** ${length}`,
        `↪️ **Curvas:** ${corners}`,
        `🏁 **Voltas registradas:** ${laps}`,
        '',
        '⏱️ **Volta mais rápida encontrada na sessão consultada**',
        `**Tempo:** ${recordTime}`,
        `**Piloto:** ${recordDriver}`,
        `**Ano:** ${recordYear}`,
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
        throw new Error(
            'Canal de autódromos não configurado.',
        );
    }

    const channel = await client.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error(
            'O canal configurado não permite enviar mensagens.',
        );
    }

    const circuits = await getCircuitDetails(season);

    if (!circuits.length) {
        throw new Error(
            `Nenhum autódromo encontrado para ${season}.`,
        );
    }

    const databaseResult = await query(
        `SELECT
            circuit_key,
            circuit_name,
            length_km,
            corners,
            race_laps,
            record_time,
            record_driver,
            record_year
         FROM formula1_circuit_data
         WHERE season = $1`,
        [season],
    );

    const circuitData = new Map(
        databaseResult.rows.map((row) => [
            String(row.circuit_key),
            row,
        ]),
    );

    const embeds = circuits.map((circuit, index) => {
        const data = circuitData.get(
            String(circuit.circuitKey),
        );

        return new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle(
                `${index + 1}. ${circuit.name || 'Autódromo'}`,
            )
            .setDescription([
                `🏁 **${circuit.grandPrix || 'Grande Prêmio'}**`,
                `📍 ${circuit.locality || 'Local não informado'}, ${circuit.country || 'País não informado'}`,
                `🏟️ **Tipo:** ${circuit.type || 'Não informado'}`,
                '',
                formatCircuitInfo(circuit, data),
            ].join('\n'))
            .setFooter({
                text: `PITLANE F1 • Temporada ${season}`,
            });
    });

    for (let index = 0; index < embeds.length; index += 10) {
        await channel.send({
            embeds: embeds.slice(index, index + 10),
        });
    }

    console.log(
        `[PITLANE F1] ${circuits.length} autódromos publicados. ${databaseResult.rows.length} registros encontrados no banco.`,
    );

    return circuits.length;
}
