
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getCircuitDetails } from './f1Circuits.js';

function isValidImageUrl(value) {
    if (typeof value !== 'string') return false;

    try {
        const url = new URL(value);

        return (
            ['https:', 'http:'].includes(url.protocol)
            && Boolean(url.hostname)
        );
    } catch {
        return false;
    }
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

    const embeds = circuits.map((circuit, index) => {
        const embed = new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle(`${index + 1}. ${circuit.name}`)
            .setDescription([
                `🏁 **${circuit.grandPrix}**`,
                `📍 ${circuit.locality}, ${circuit.country}`,
                `🏟️ Tipo: ${circuit.type || 'Não informado'}`,
            ].join('\n'))
            .setFooter({
                text: `PITLANE F1 • Temporada ${season}`,
            });

        if (isValidImageUrl(circuit.image)) {
            embed.setImage(circuit.image);
        }

        return embed;
    });

    for (let i = 0; i < embeds.length; i += 10) {
        await channel.send({
            embeds: embeds.slice(i, i + 10),
        });
    }

    return circuits.length;
}
