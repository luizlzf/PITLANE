
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';

import {
    requireManager,
    getChampionship
} from './auxiliares.js';

// INSCREVER PILOTO
export async function inscreverPiloto(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const usuario = interaction.options.getUser('membro');
    const nome = (
        interaction.options.getString('nome') || usuario.username
    ).trim();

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

    if (campeonato.status !== 'active') {
        return interaction.reply({
            content: '❌ Não é possível inscrever pilotos em um campeonato encerrado.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `INSERT INTO championship_drivers (
            championship_id,
            guild_id,
            user_id,
            display_name
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (championship_id, user_id) DO NOTHING
        RETURNING *`,
        [
            campeonatoId,
            interaction.guildId,
            usuario.id,
            nome
        ]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '⚠️ Esse piloto já está inscrito no campeonato.',
            ephemeral: true
        });
    }

    const embed = new EmbedBuilder()
        .setColor(0x27AE60)
        .setTitle('🏎️ Piloto inscrito')
        .setDescription(
            `${usuario} foi inscrito no campeonato **${campeonato.name}**.`
        )
        .addFields({
            name: 'Nick registrado',
            value: nome
        })
        .setTimestamp();

    return interaction.reply({
        embeds: [embed]
    });
}

// LISTAR PILOTOS
export async function listarPilotos(interaction) {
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
        `SELECT user_id, display_name
         FROM championship_drivers
         WHERE championship_id = $1
           AND guild_id = $2
         ORDER BY display_name ASC`,
        [
            campeonatoId,
            interaction.guildId
        ]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '📋 Nenhum piloto inscrito nesse campeonato.',
            ephemeral: true
        });
    }

    const descricao = result.rows.map((piloto, index) =>
        `${index + 1}. **${piloto.display_name || 'Sem nome'}** — <@${piloto.user_id}>`
    ).join('\n');

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle(`🏎️ Pilotos — ${campeonato.name}`)
        .setDescription(descricao.slice(0, 4000))
        .setFooter({
            text: `Total de pilotos: ${result.rows.length}`
        })
        .setTimestamp();

    return interaction.reply({
        embeds: [embed]
    });
}

// REMOVER PILOTO SEM APAGAR HISTÓRICO
export async function removerPiloto(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const usuario = interaction.options.getUser('membro');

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

    const connection = await pool.connect();

    let pilotoRemovido = false;

    try {
        await connection.query('BEGIN');

        // LOCALIZAR E BLOQUEAR O REGISTRO DO PILOTO
        const driverResult = await connection.query(
            `SELECT id, display_name
             FROM championship_drivers
             WHERE championship_id = $1
               AND guild_id = $2
               AND user_id = $3
             FOR UPDATE`,
            [
                campeonatoId,
                interaction.guildId,
                usuario.id
            ]
        );

        const piloto = driverResult.rows[0];

        if (!piloto) {
            await connection.query('ROLLBACK');

            return interaction.reply({
                content: '❌ Esse piloto não está inscrito no campeonato.',
                ephemeral: true
            });
        }

        // VERIFICAR SE POSSUI RESULTADOS REGISTRADOS
        const results = await connection.query(
            `SELECT COUNT(*)::INTEGER AS total
             FROM championship_results
             WHERE driver_id = $1`,
            [piloto.id]
        );

        const totalResultados = results.rows[0].total;

        if (totalResultados > 0) {
            await connection.query('ROLLBACK');

            return interaction.reply({
                content:
                    `❌ **Remoção bloqueada.**\n\n` +
                    `O piloto **${piloto.display_name}** possui ` +
                    `${totalResultados} resultado(s) registrado(s) neste campeonato.\n\n` +
                    `Para preservar o histórico, não é permitido excluir esse cadastro.`,
                ephemeral: true
            });
        }

        // REMOVER VÍNCULO COM EQUIPE
        await connection.query(
            `DELETE FROM championship_team_drivers
             WHERE driver_id = $1`,
            [piloto.id]
        );

        // REMOVER PILOTO SEM RESULTADOS
        await connection.query(
            `DELETE FROM championship_drivers
             WHERE id = $1`,
            [piloto.id]
        );

        await connection.query('COMMIT');

        pilotoRemovido = true;

    } catch (error) {
        await connection.query('ROLLBACK').catch(() => {});
        throw error;

    } finally {
        connection.release();
    }

    if (!pilotoRemovido) return;

    const embed = new EmbedBuilder()
        .setColor(0xE74C3C)
        .setTitle('🗑️ Piloto removido')
        .setDescription(
            `${usuario} foi removido do campeonato **${campeonato.name}**.`
        )
        .setFooter({
            text: 'PITLANE F1 • Direção de Eventos'
        })
        .setTimestamp();

    return interaction.reply({
        embeds: [embed]
    });
}
