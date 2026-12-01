import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSeasonCircuits } from './f1Circuits.js';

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

    const circuits = await getSeasonCircuits(season);

    if (!circuits.length) {
        throw new Error('Nenhum autódromo encontrado.');
    }

    const embed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle(`🏁 Autódromos da Fórmula 1 — ${season}`)
        .setDescription(
            circuits.map((circuit) => [
                `**${circuit.round}. ${circuit.name}**`,
                `📍 ${circuit.locality}, ${circuit.country}`,
                `🏆 ${circuit.grandPrix}`,
            ].join('\n')).join('\n\n'),
        )
        .setFooter({
            text: `PITLANE F1 • ${circuits.length} autódromos`,
        })
        .setTimestamp();

    await channel.send({ embeds: [embed] });

    return circuits.length;
}
