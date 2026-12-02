
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';

const MANAGER_ROLE = '🎪 Diretor de Eventos';

function isManager(interaction) {
    return interaction.member?.roles?.cache?.some(
        role => role.name === MANAGER_ROLE
    ) ?? false;
}

async function requireManager(interaction) {
    if (isManager(interaction)) return true;

    await interaction.reply({
        content: `Você precisa do cargo **${MANAGER_ROLE}** para realizar essa ação.`,
        ephemeral: true
    });

    return false;
}

async function buscarEtapa(roundId, guildId) {
    const result = await pool.query(
        `SELECT
            r.id AS round_id,
            r.name AS round_name,
            r.round_number,
            r.championship_id,
            r.status AS round_status,
            c.name AS championship_name,
            c.championship_type
         FROM championship_rounds r
         JOIN championships c ON c.id = r.championship_id
         WHERE r.id = $1
           AND c.guild_id = $2`,
        [roundId, guildId]
    );

    return result.rows[0] || null;
}

async function buscarPiloto(championshipId, userId) {
    const result = await pool.query(
        `SELECT id, user_id, display_name
         FROM championship_drivers
         WHERE championship_id = $1
           AND user_id = $2`,
        [championshipId, userId]
    );

    return result.rows[0] || null;
}

async function buscarEquipe(driverId, championshipId) {
    const result = await pool.query(
        `SELECT t.id, t.name
         FROM championship_team_drivers td
         JOIN championship_teams t ON t.id = td.team_id
         WHERE td.driver_id = $1
           AND t.championship_id = $2`,
        [driverId, championshipId]
    );

    return result.rows[0] || null;
}

async function calcularPontos(championshipId, position, present) {
    if (!present) return 0;

    const result = await pool.query(
        `SELECT points
         FROM championship_points
         WHERE championship_id = $1
           AND position = $2`,
        [championshipId, position]
    );

    return result.rows.length
        ? Number(result.rows[0].points)
        : 0;
}

function criarEmbedResultado(round, driver, position, points, present, late, team, observations, resultId) {
    const embed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle('🏁 Resultado registrado')
        .setDescription(
            `**${round.championship_name}**\n` +
            `${round.round_name} — Etapa ${round.round_number}`
        )
        .addFields(
            {
                name: 'Piloto',
                value: driver.display_name,
                inline: true
            },
            {
                name: 'Posição',
                value: `${position}º`,
                inline: true
            },
            {
                name: 'Pontuação',
                value: `${points} pontos`,
                inline: true
            },
            {
                name: 'Presença',
                value: present ? 'Presente' : 'Ausente',
                inline: true
            },
            {
                name: 'Atraso',
                value: late ? 'Sim' : 'Não',
                inline: true
            },
            {
                name: 'Equipe',
                value: team?.name || 'Não se aplica',
                inline: true
            }
        )
        .setFooter({
            text: `Registro #${resultId}`
        })
        .setTimestamp();

    if (observations) {
        embed.addFields({
            name: 'Observações',
            value: observations
        });
    }

    return embed;
}

// REGISTRAR RESULTADO
export async function registrarResultado(interaction) {
    try {
        if (!await requireManager(interaction)) return;

        const roundId = interaction.options.getInteger('etapa');
        const user = interaction.options.getUser('piloto');
        const position = interaction.options.getInteger('posicao');
        const present = interaction.options.getBoolean('presente');
        const late = interaction.options.getBoolean('atrasado');
        const observations =
            interaction.options.getString('observacoes') || null;

        const round = await buscarEtapa(roundId, interaction.guildId);

        if (!round) {
            return interaction.reply({
                content: '❌ Etapa não encontrada neste servidor.',
                ephemeral: true
            });
        }

        if (round.round_status === 'finished') {
            return interaction.reply({
                content: '❌ Essa etapa já foi encerrada.',
                ephemeral: true
            });
        }

        const driver = await buscarPiloto(round.championship_id, user.id);

        if (!driver) {
            return interaction.reply({
                content: '❌ Esse piloto não está inscrito no campeonato.',
                ephemeral: true
            });
        }

        const existing = await pool.query(
            `SELECT id
             FROM championship_results
             WHERE round_id = $1
               AND driver_id = $2`,
            [roundId, driver.id]
        );

        if (existing.rows.length) {
            return interaction.reply({
                content: '❌ Esse piloto já possui resultado nesta etapa. Use `/eventos resultado corrigir` para alterá-lo.',
                ephemeral: true
            });
        }

        const team = round.championship_type === 'team'
            ? await buscarEquipe(driver.id, round.championship_id)
            : null;

        const points = await calcularPontos(
            round.championship_id,
            position,
            present
        );

        const result = await pool.query(
            `INSERT INTO championship_results
             (
                round_id,
                driver_id,
                team_id,
                position,
                points,
                present,
                late,
                observations,
                registered_by,
                registered_at
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
             RETURNING id`,
            [
                roundId,
                driver.id,
                team?.id || null,
                position,
                points,
                present,
                late,
                observations,
                interaction.user.id
            ]
        );

        const embed = criarEmbedResultado(
            round,
            driver,
            position,
            points,
            present,
            late,
            team,
            observations,
            result.rows[0].id
        );

        embed.setTitle('🏁 Resultado registrado');

        return interaction.reply({
            embeds: [embed]
        });

    } catch (error) {
        console.error('[EVENTOS - REGISTRAR RESULTADO]', error);

        const response = {
            content: '❌ Erro ao registrar o resultado. Verifique os logs do bot.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(response);
        }

        return interaction.reply(response);
    }
}

// CONSULTAR RESULTADOS
export async function consultarResultados(interaction) {
    try {
        const roundId = interaction.options.getInteger('etapa');
        const round = await buscarEtapa(roundId, interaction.guildId);

        if (!round) {
            return interaction.reply({
                content: '❌ Etapa não encontrada neste servidor.',
                ephemeral: true
            });
        }

        const result = await pool.query(
            `SELECT
                cr.id,
                cr.position,
                cr.points,
                cr.present,
                cr.late,
                cr.observations,
                d.display_name,
                t.name AS team_name
             FROM championship_results cr
             JOIN championship_drivers d ON d.id = cr.driver_id
             LEFT JOIN championship_teams t ON t.id = cr.team_id
             WHERE cr.round_id = $1
             ORDER BY
                cr.position ASC,
                cr.points DESC,
                d.display_name ASC`,
            [roundId]
        );

        if (!result.rows.length) {
            return interaction.reply({
                content: 'Ainda não existem resultados registrados para essa etapa.',
                ephemeral: true
            });
        }

        const lines = result.rows.slice(0, 30).map(row => {
            const status = row.present ? '✅' : '❌';
            const late = row.late ? ' ⏰' : '';
            const team = row.team_name ? ` — ${row.team_name}` : '';

            return (
                `**${row.position}º** ${row.display_name}${team}\n` +
                `${status}${late} | **${Number(row.points)} pontos**`
            );
        });

        const embed = new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle('🏁 Resultados da etapa')
            .setDescription(
                `**${round.championship_name}**\n` +
                `${round.round_name} — Etapa ${round.round_number}\n\n` +
                lines.join('\n\n')
            )
            .setFooter({
                text: `${result.rows.length} resultado(s) registrado(s)`
            })
            .setTimestamp();

        if (result.rows.length > 30) {
            embed.addFields({
                name: 'Observação',
                value: `Exibindo os primeiros 30 de ${result.rows.length} resultados.`
            });
        }

        return interaction.reply({
            embeds: [embed]
        });

    } catch (error) {
        console.error('[EVENTOS - CONSULTAR RESULTADOS]', error);

        const response = {
            content: '❌ Erro ao consultar os resultados.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(response);
        }

        return interaction.reply(response);
    }
}

// CORRIGIR RESULTADO
export async function corrigirResultado(interaction) {
    try {
        if (!await requireManager(interaction)) return;

        const roundId = interaction.options.getInteger('etapa');
        const user = interaction.options.getUser('piloto');
        const position = interaction.options.getInteger('posicao');
        const present = interaction.options.getBoolean('presente');
        const late = interaction.options.getBoolean('atrasado');
        const observations =
            interaction.options.getString('observacoes');

        const round = await buscarEtapa(roundId, interaction.guildId);

        if (!round) {
            return interaction.reply({
                content: '❌ Etapa não encontrada neste servidor.',
                ephemeral: true
            });
        }

        const driver = await buscarPiloto(round.championship_id, user.id);

        if (!driver) {
            return interaction.reply({
                content: '❌ Esse piloto não está inscrito no campeonato.',
                ephemeral: true
            });
        }

        const existing = await pool.query(
            `SELECT id
             FROM championship_results
             WHERE round_id = $1
               AND driver_id = $2`,
            [roundId, driver.id]
        );

        if (!existing.rows.length) {
            return interaction.reply({
                content: '❌ Esse piloto ainda não possui resultado nesta etapa.',
                ephemeral: true
            });
        }

        const team = round.championship_type === 'team'
            ? await buscarEquipe(driver.id, round.championship_id)
            : null;

        const points = await calcularPontos(
            round.championship_id,
            position,
            present
        );

        const update = await pool.query(
            `UPDATE championship_results
             SET
                team_id = $1,
                position = $2,
                points = $3,
                present = $4,
                late = $5,
                observations = COALESCE($6, observations),
                updated_at = NOW()
             WHERE round_id = $7
               AND driver_id = $8
             RETURNING id`,
            [
                team?.id || null,
                position,
                points,
                present,
                late,
                observations || null,
                roundId,
                driver.id
            ]
        );

        const embed = criarEmbedResultado(
            round,
            driver,
            position,
            points,
            present,
            late,
            team,
            observations,
            update.rows[0].id
        );

        embed.setTitle('🛠️ Resultado corrigido');

        return interaction.reply({
            embeds: [embed]
        });

    } catch (error) {
        console.error('[EVENTOS - CORRIGIR RESULTADO]', error);

        const response = {
            content: '❌ Erro ao corrigir o resultado. Verifique os logs do bot.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(response);
        }

        return interaction.reply(response);
    }
}
  
