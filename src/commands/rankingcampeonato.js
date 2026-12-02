import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import { pool } from '../database/database.js';

export default {
    data: new SlashCommandBuilder()
        .setName('rankingcampeonato')
        .setDescription('Consulta a classificação dos campeonatos')
        .addSubcommand(subcommand =>
            subcommand
                .setName('consultar')
                .setDescription('Mostra a classificação de um campeonato')
                .addIntegerOption(option =>
                    option
                        .setName('campeonato')
                        .setDescription('ID do campeonato')
                        .setRequired(true)
                        .setMinValue(1)
                )
        ),

    async execute(interaction) {
        const campeonatoId = interaction.options.getInteger('campeonato');

        await interaction.deferReply();

        try {
            const campeonatoResult = await pool.query(
                `SELECT id, name, championship_type
                 FROM championships
                 WHERE id = $1 AND guild_id = $2`,
                [campeonatoId, interaction.guildId]
            );

            if (campeonatoResult.rowCount === 0) {
                return interaction.editReply(
                    'Campeonato não encontrado neste servidor.'
                );
            }

            const campeonato = campeonatoResult.rows[0];

            // Classificação individual
            const pilotosResult = await pool.query(
                `SELECT
                    d.id,
                    d.user_id,
                    d.display_name,
                    COALESCE(SUM(r.points), 0) AS total_points,
                    COUNT(r.id) FILTER (
                        WHERE r.present = TRUE
                    ) AS participations,
                    COUNT(r.id) FILTER (
                        WHERE r.position = 1 AND r.present = TRUE
                    ) AS victories
                 FROM championship_drivers d
                 LEFT JOIN championship_results r
                    ON r.driver_id = d.id
                    AND r.round_id IN (
                        SELECT id
                        FROM championship_rounds
                        WHERE championship_id = $1
                    )
                 WHERE d.championship_id = $1
                 GROUP BY d.id, d.user_id, d.display_name
                 ORDER BY total_points DESC, victories DESC, d.display_name ASC`,
                [campeonatoId]
            );

            if (pilotosResult.rowCount === 0) {
                return interaction.editReply(
                    'Ainda não existem pilotos inscritos neste campeonato.'
                );
            }

            const medalhas = ['🥇', '🥈', '🥉'];

            const pilotosTexto = pilotosResult.rows
                .slice(0, 10)
                .map((piloto, index) => {
                    const colocacao = medalhas[index] || `**${index + 1}º**`;

                    return (
                        `${colocacao} <@${piloto.user_id}>\n` +
                        `└ **${Number(piloto.total_points)} pontos**` +
                        ` • ${piloto.victories} vitória(s)` +
                        ` • ${piloto.participations} participação(ões)`
                    );
                })
                .join('\n\n');

            const embed = new EmbedBuilder()
                .setColor('#E10600')
                .setTitle(`🏆 Classificação | ${campeonato.name}`)
                .setDescription(
                    `**Classificação dos pilotos**\n\n${pilotosTexto}`
                )
                .setFooter({
                    text: 'PITLANE F1 • Sistema de Campeonatos'
                })
                .setTimestamp();

            // Classificação de equipes, somente em campeonatos por equipes
            if (campeonato.championship_type === 'team') {
                const equipesResult = await pool.query(
                    `SELECT
                        t.id,
                        t.name,
                        COALESCE(SUM(r.points), 0) AS total_points,
                        COUNT(r.id) FILTER (
                            WHERE r.position = 1 AND r.present = TRUE
                        ) AS victories
                     FROM championship_teams t
                     LEFT JOIN championship_team_drivers td
                        ON td.team_id = t.id
                     LEFT JOIN championship_results r
                        ON r.driver_id = td.driver_id
                        AND r.round_id IN (
                            SELECT id
                            FROM championship_rounds
                            WHERE championship_id = $1
                        )
                     WHERE t.championship_id = $1
                     GROUP BY t.id, t.name
                     ORDER BY total_points DESC, victories DESC, t.name ASC`,
                    [campeonatoId]
                );

                const equipesTexto = equipesResult.rows.length
                    ? equipesResult.rows
                        .slice(0, 10)
                        .map((equipe, index) => {
                            const colocacao = medalhas[index] || `**${index + 1}º**`;

                            return (
                                `${colocacao} **${equipe.name}**\n` +
                                `└ **${Number(equipe.total_points)} pontos**` +
                                ` • ${equipe.victories} vitória(s)`
                            );
                        })
                        .join('\n\n')
                    : 'Nenhuma equipe cadastrada.';

                embed.addFields({
                    name: '🏎️ Classificação de construtores',
                    value: equipesTexto
                });
            }

            return interaction.editReply({
                embeds: [embed]
            });

        } catch (error) {
            console.error('[RANKING CAMPEONATO]', error);

            return interaction.editReply(
                'Ocorreu um erro ao consultar a classificação do campeonato.'
            );
        }
    }
};
