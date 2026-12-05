
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSessionResults } from './f1Results.js';
import { getPracticeResults } from './f1PracticeResults.js';
import { getOpenF1Results } from './openF1Results.js';

const PRACTICE_TYPES = [
    'practice1',
    'practice2',
    'practice3',
];

export async function publishSessionResults(
    client,
    guildId,
    season,
    round,
    session,
    mode = 'historico',
) {
    const configResult = await query(
        `SELECT results_channel_id
         FROM formula1_guild_config
         WHERE guild_id = $1 AND enabled = TRUE`,
        [guildId],
    );

    if (!configResult.rows.length) {
        throw new Error('Servidor sem configuração ativa.');
    }

    const channelId = configResult.rows[0].results_channel_id;

    if (!channelId) {
        throw new Error('Canal de resultados não configurado.');
    }

    const guild = await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error('Canal de resultados inválido.');
    }

    let data;

    if (mode === 'atual') {
        if (season !== new Date().getFullYear()) {
            throw new Error('O modo atual só aceita a temporada do ano vigente.');
        }

        data = await getOpenF1Results(season, round, session);
    } else if (mode === 'historico') {
        data = PRACTICE_TYPES.includes(session)
            ? await getPracticeResults(season, round, session)
            : await getSessionResults(season, round, session);
    } else {
        throw new Error('Modo de publicação inválido.');
    }

    if (!data.available) {
        throw new Error(
            `Os resultados de ${data.session || session} ainda não estão disponíveis. Tente novamente mais tarde.`,
        );
    }

    if (!data.results?.length) {
        throw new Error('Nenhum resultado foi encontrado.');
    }

    const driverLines = data.results.map((driver) => {
        const extraInfo = PRACTICE_TYPES.includes(session)
            ? `📊 Diferença: ${driver.gap || '-'}\n🔄 Voltas: ${driver.laps ?? '-'}`
            : `⏱️ ${driver.time || '-'}\n⭐ ${driver.points ?? '0'} pontos`;

        return [
            `**${driver.position}º — ${driver.driver}**`,
            `🏎️ ${driver.team}`,
            extraInfo,
        ].join('\n');
    });

    const embeds = [];
    let currentLines = [];
    let currentLength = 0;

    for (const line of driverLines) {
        if (currentLength + line.length > 3500) {
            embeds.push(
                new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle(`🏁 ${data.raceName} — ${data.session}`)
                    .setDescription(currentLines.join('\n\n')),
            );

            currentLines = [];
            currentLength = 0;
        }

        currentLines.push(line);
        currentLength += line.length;
    }

    if (currentLines.length) {
        embeds.push(
            new EmbedBuilder()
                .setColor(0xE10600)
                .setTitle(`🏁 ${data.raceName} — ${data.session}`)
                .setDescription(currentLines.join('\n\n')),
        );
    }

    for (let i = 0; i < embeds.length; i++) {
        embeds[i].setFooter({
            text: `PITLANE F1 • ${season} • ${data.circuit || ''} • Página ${i + 1}/${embeds.length}`,
        });
    }

    await channel.send({ embeds });

    return {
        raceName: data.raceName,
        session: data.session,
        drivers: data.results.length,
    };
}
