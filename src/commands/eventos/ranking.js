
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';

async function buscarCampeonato(interaction) {
    const campeonatoId = interaction.options.getInteger('campeonato');

    const result = await pool.query(
        `SELECT id, name, championship_type
         FROM championships
         WHERE id = $1 AND guild_id = $2`,
        [campeonatoId, interaction.guildId]
    );

    return result.rows[0] || null;
}

async function buscarPilotos(campeonatoId) {
    const result = await pool.query(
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
         ORDER BY
            SUM(r.points) DESC NULLS LAST,
            COUNT(r.id) FILTER (
                WHERE r.position = 1 AND r.present = TRUE
            ) DESC,
            d.display_name ASC`,
        [campeonatoId]
    );

    return result.rows;
}

async function buscarEquipes(campeonatoId) {
    const result = await pool.query(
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
         ORDER BY
            SUM(r.points) DESC NULLS LAST,
            COUNT(r.id) FILTER (
                WHERE r.position = 1 AND r.present = TRUE
            ) DESC,
            t.name ASC`,
        [campeonatoId]
    );

    return result.rows;
}

function formatarColocacao(index) {
    const medalhas = ['🥇', '🥈', '🥉'];

    return medalhas[index] || `**${index + 1}º**`;
}

function montarTextoPilotos(pilotos) {
    if (!pilotos.length) {
        return 'Nenhum piloto inscrito neste campeonato.';
    }

    return pilotos.slice(0, 10).map((piloto, index) => {
        return (
            `${formatarColocacao(index)} <@${piloto.user_id}>\n` +
            `└ **${Number(piloto.total_points)} pontos**` +
            ` • ${piloto.victories} vitória(s)` +
            ` • ${piloto.participations} participação(ões)`
        );
    }).join('\n\n');
}

function montarTextoEquipes(equipes) {
    if (!equipes.length) {
        return 'Nenhuma equipe cadastrada neste campeonato.';
    }

    return equipes.slice(0, 10).map((equipe, index) => {
        return (
            `${formatarColocacao(index)} **${equipe.name}**\n` +
            `└ **${Number(equipe.total_points)} pontos**` +
            ` • ${equipe.victories} vitória(s)`
        );
    }).join('\n\n');
}

function criarEmbed(campeonato, titulo) {
    return new EmbedBuilder()
        .setColor('#E10600')
        .setTitle(`🏆 ${titulo} | ${campeonato.name}`)
        .setFooter({
            text: 'PITLANE F1 • Sistema de Campeonatos'
        })
        .setTimestamp();
}

async function prepararConsulta(interaction) {
    await interaction.deferReply();

    const campeonato = await buscarCampeonato(interaction);

    if (!campeonato) {
        await interaction.editReply(
            'Campeonato não encontrado neste servidor.'
        );

        return null;
    }

    return campeonato;
}

export async function consultarRanking(interaction) {
    try {
        const campeonato = await prepararConsulta(interaction);
        if (!campeonato) return;

        const pilotos = await buscarPilotos(campeonato.id);
        const embed = criarEmbed(campeonato, 'Classificação');

        embed.setDescription(
            `**🏁 Classificação dos pilotos**\n\n${montarTextoPilotos(pilotos)}`
        );

        if (campeonato.championship_type === 'team') {
            const equipes = await buscarEquipes(campeonato.id);

            embed.addFields({
                name: '🏎️ Classificação de construtores',
                value: montarTextoEquipes(equipes)
            });
        }

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        console.error('[RANKING CONSULTAR]', error);

        return interaction.editReply(
            'Ocorreu um erro ao consultar a classificação.'
        );
    }
}

export async function consultarRankingPilotos(interaction) {
    try {
        const campeonato = await prepararConsulta(interaction);
        if (!campeonato) return;

        const pilotos = await buscarPilotos(campeonato.id);
        const embed = criarEmbed(campeonato, 'Classificação dos pilotos');

        embed.setDescription(montarTextoPilotos(pilotos));

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        console.error('[RANKING PILOTOS]', error);

        return interaction.editReply(
            'Ocorreu um erro ao consultar a classificação dos pilotos.'
        );
    }
}

export async function consultarRankingEquipes(interaction) {
    try {
        const campeonato = await prepararConsulta(interaction);
        if (!campeonato) return;

        if (campeonato.championship_type !== 'team') {
            return interaction.editReply(
                'Este campeonato não utiliza classificação por equipes.'
            );
        }

        const equipes = await buscarEquipes(campeonato.id);
        const embed = criarEmbed(campeonato, 'Classificação de construtores');

        embed.setDescription(montarTextoEquipes(equipes));

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        console.error('[RANKING EQUIPES]', error);

        return interaction.editReply(
            'Ocorreu um erro ao consultar a classificação das equipes.'
        );
    }
}
