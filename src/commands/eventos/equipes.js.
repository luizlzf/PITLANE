
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';
import {
    requireManager,
    getChampionship
} from './auxiliares.js';

export async function criarEquipe(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const nome = interaction.options.getString('nome');

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    if (campeonato.championship_type !== 'team') {
        return interaction.reply({
            content: '❌ Esse campeonato não utiliza o formato por equipes.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `INSERT INTO championship_teams
            (championship_id, name)
         VALUES ($1, $2)
         ON CONFLICT (championship_id, name) DO NOTHING
         RETURNING *`,
        [campeonatoId, nome]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '⚠️ Já existe uma equipe com esse nome.',
            ephemeral: true
        });
    }

    const equipe = result.rows[0];

    const embed = new EmbedBuilder()
        .setColor(0x27AE60)
        .setTitle('🏎️ Equipe criada')
        .setDescription(
            `A equipe **${equipe.name}** foi criada no campeonato **${campeonato.name}**.`
        )
        .addFields({
            name: 'ID da equipe',
            value: String(equipe.id)
        })
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function listarEquipes(interaction) {
    const campeonatoId = interaction.options.getInteger('campeonato');

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `SELECT
            t.id,
            t.name,
            COUNT(td.driver_id)::INTEGER AS total_pilotos,
            COALESCE(
                STRING_AGG(d.display_name, ', ' ORDER BY d.display_name),
                'Nenhum piloto vinculado'
            ) AS pilotos
         FROM championship_teams t
         LEFT JOIN championship_team_drivers td
            ON td.team_id = t.id
         LEFT JOIN championship_drivers d
            ON d.id = td.driver_id
         WHERE t.championship_id = $1
         GROUP BY t.id, t.name
         ORDER BY t.name ASC`,
        [campeonatoId]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '📋 Nenhuma equipe cadastrada nesse campeonato.',
            ephemeral: true
        });
    }

    const descricao = result.rows.map(equipe =>
        `**#${equipe.id} — ${equipe.name}**\n` +
        `Pilotos (${equipe.total_pilotos}): ${equipe.pilotos}`
    ).join('\n\n');

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle(`🏁 Equipes — ${campeonato.name}`)
        .setDescription(descricao)
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function vincularPiloto(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const equipeId = interaction.options.getInteger('equipe');
    const usuario = interaction.options.getUser('usuario');

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    if (campeonato.championship_type !== 'team') {
        return interaction.reply({
            content: '❌ Esse campeonato não utiliza equipes.',
            ephemeral: true
        });
    }

    const equipeResult = await pool.query(
        `SELECT *
         FROM championship_teams
         WHERE id = $1 AND championship_id = $2`,
        [equipeId, campeonatoId]
    );

    if (!equipeResult.rows.length) {
        return interaction.reply({
            content: '❌ Equipe não encontrada nesse campeonato.',
            ephemeral: true
        });
    }

    const pilotoResult = await pool.query(
        `SELECT *
         FROM championship_drivers
         WHERE championship_id = $1
           AND guild_id = $2
           AND user_id = $3`,
        [campeonatoId, interaction.guildId, usuario.id]
    );

    if (!pilotoResult.rows.length) {
        return interaction.reply({
            content: '❌ Esse usuário não está inscrito no campeonato.',
            ephemeral: true
        });
    }

    const piloto = pilotoResult.rows[0];

    const result = await pool.query(
        `INSERT INTO championship_team_drivers
            (team_id, driver_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING
         RETURNING *`,
        [equipeId, piloto.id]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '⚠️ Esse piloto já está vinculado a uma equipe.',
            ephemeral: true
        });
    }

    const embed = new EmbedBuilder()
        .setColor(0x27AE60)
        .setTitle('🤝 Piloto vinculado')
        .setDescription(
            `**${piloto.display_name}** foi vinculado à equipe **${equipeResult.rows[0].name}**.`
        )
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function desvincularPiloto(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const usuario = interaction.options.getUser('usuario');

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    const pilotoResult = await pool.query(
        `SELECT id, display_name
         FROM championship_drivers
         WHERE championship_id = $1
           AND guild_id = $2
           AND user_id = $3`,
        [campeonatoId, interaction.guildId, usuario.id]
    );

    if (!pilotoResult.rows.length) {
        return interaction.reply({
            content: '❌ Piloto não encontrado nesse campeonato.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `DELETE FROM championship_team_drivers
         WHERE driver_id = $1
         RETURNING *`,
        [pilotoResult.rows[0].id]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '⚠️ Esse piloto não está vinculado a nenhuma equipe.',
            ephemeral: true
        });
    }

    return interaction.reply({
        content: `✅ **${pilotoResult.rows[0].display_name}** foi desvinculado da equipe.`
    });
}

export async function removerEquipe(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const equipeId = interaction.options.getInteger('equipe');

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
        await client.query('BEGIN');
        transactionStarted = true;

        const equipeResult = await client.query(
            `SELECT *
             FROM championship_teams
             WHERE id = $1 AND championship_id = $2
             FOR UPDATE`,
            [equipeId, campeonatoId]
        );

        if (!equipeResult.rows.length) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return interaction.reply({
                content: '❌ Equipe não encontrada nesse campeonato.',
                ephemeral: true
            });
        }

        await client.query(
            `UPDATE championship_results
             SET team_id = NULL
             WHERE team_id = $1`,
            [equipeId]
        );

        await client.query(
            `DELETE FROM championship_team_drivers
             WHERE team_id = $1`,
            [equipeId]
        );

        await client.query(
            `DELETE FROM championship_teams
             WHERE id = $1 AND championship_id = $2`,
            [equipeId, campeonatoId]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        return interaction.reply({
            content: `🗑️ A equipe **${equipeResult.rows[0].name}** foi removida. Os resultados dos pilotos foram preservados.`
        });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error('[PITLANE F1] Erro ao remover equipe:', error);

        return interaction.reply({
            content: '❌ Ocorreu um erro ao remover a equipe.',
            ephemeral: true
        });

    } finally {
        client.release();
    }
}
