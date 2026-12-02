
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';
import {
    requireManager,
    deleteDiscordEvent
} from './auxiliares.js';

export async function criarCampeonato(interaction) {
    if (!(await requireManager(interaction))) return;

    const temporadaId = interaction.options.getInteger('temporada');
    const nome = interaction.options.getString('nome');
    const tipo = interaction.options.getString('tipo');

    const temporadaResult = await pool.query(
        `SELECT *
         FROM championship_seasons
         WHERE id = $1 AND guild_id = $2`,
        [temporadaId, interaction.guildId]
    );

    if (!temporadaResult.rows.length) {
        return interaction.reply({
            content: '❌ Temporada não encontrada.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `INSERT INTO championships
            (season_id, guild_id, name, championship_type)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [temporadaId, interaction.guildId, nome, tipo]
    );

    const campeonato = result.rows[0];

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle('🏁 Campeonato criado')
        .setDescription(`**${campeonato.name}** foi criado com sucesso.`)
        .addFields(
            { name: 'ID', value: String(campeonato.id), inline: true },
            {
                name: 'Formato',
                value: tipo === 'solo' ? 'Individual' : 'Por equipes',
                inline: true
            },
            {
                name: 'Temporada',
                value: `${temporadaResult.rows[0].name} (${temporadaResult.rows[0].year})`
            }
        )
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function listarCampeonatos(interaction) {
    const temporadaId = interaction.options.getInteger('temporada');

    const temporadaResult = await pool.query(
        `SELECT *
         FROM championship_seasons
         WHERE id = $1 AND guild_id = $2`,
        [temporadaId, interaction.guildId]
    );

    if (!temporadaResult.rows.length) {
        return interaction.reply({
            content: '❌ Temporada não encontrada.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `SELECT id, name, championship_type, status
         FROM championships
         WHERE season_id = $1 AND guild_id = $2
         ORDER BY id ASC`,
        [temporadaId, interaction.guildId]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '📋 Essa temporada ainda não possui campeonatos.',
            ephemeral: true
        });
    }

    const descricao = result.rows.map(campeonato => {
        const formato = campeonato.championship_type === 'solo'
            ? 'Individual'
            : 'Por equipes';

        return (
            `**#${campeonato.id} — ${campeonato.name}**\n` +
            `Formato: ${formato}\n` +
            `Status: ${campeonato.status}`
        );
    }).join('\n\n');

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle(`🏆 Campeonatos — ${temporadaResult.rows[0].name}`)
        .setDescription(descricao)
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function removerCampeonato(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');

    await interaction.deferReply({ ephemeral: true });

    const client = await pool.connect();
    let transactionStarted = false;
    let discordEventIds = [];

    try {
        await client.query(`
            ALTER TABLE championship_rounds
            ADD COLUMN IF NOT EXISTS discord_event_id TEXT
        `);

        await client.query('BEGIN');
        transactionStarted = true;

        const campeonatoResult = await client.query(
            `SELECT *
             FROM championships
             WHERE id = $1 AND guild_id = $2
             FOR UPDATE`,
            [campeonatoId, interaction.guildId]
        );

        if (!campeonatoResult.rows.length) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return interaction.editReply('❌ Campeonato não encontrado.');
        }

        const campeonato = campeonatoResult.rows[0];

        const eventsResult = await client.query(
            `SELECT discord_event_id
             FROM championship_rounds
             WHERE championship_id = $1
               AND discord_event_id IS NOT NULL`,
            [campeonatoId]
        );

        discordEventIds = eventsResult.rows
            .map(row => row.discord_event_id)
            .filter(Boolean);

        await client.query(
            `DELETE FROM championship_results
             WHERE round_id IN (
                 SELECT id
                 FROM championship_rounds
                 WHERE championship_id = $1
             )`,
            [campeonatoId]
        );

        await client.query(
            `DELETE FROM championship_team_drivers
             WHERE team_id IN (
                 SELECT id
                 FROM championship_teams
                 WHERE championship_id = $1
             )`,
            [campeonatoId]
        );

        await client.query(
            `DELETE FROM championship_teams
             WHERE championship_id = $1`,
            [campeonatoId]
        );

        await client.query(
            `DELETE FROM championship_drivers
             WHERE championship_id = $1`,
            [campeonatoId]
        );

        await client.query(
            `DELETE FROM championship_points
             WHERE championship_id = $1`,
            [campeonatoId]
        );

        await client.query(
            `DELETE FROM championship_rounds
             WHERE championship_id = $1`,
            [campeonatoId]
        );

        await client.query(
            `DELETE FROM championships
             WHERE id = $1 AND guild_id = $2`,
            [campeonatoId, interaction.guildId]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        const deletionResults = await Promise.all(
            discordEventIds.map(eventId =>
                deleteDiscordEvent(interaction.guild, eventId)
            )
        );

        const failedEvents = deletionResults.filter(
            success => !success
        ).length;

        const embed = new EmbedBuilder()
            .setColor(0xE74C3C)
            .setTitle('🗑️ Campeonato removido')
            .setDescription(
                `O campeonato **${campeonato.name}** foi removido.`
            )
            .addFields({
                name: 'Eventos do Discord',
                value: failedEvents === 0
                    ? 'Todos os eventos associados foram removidos.'
                    : `${failedEvents} evento(s) não puderam ser removidos.`
            })
            .setTimestamp();

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error(
            '[PITLANE F1] Erro ao remover campeonato:',
            error
        );

        return interaction.editReply(
            '❌ Ocorreu um erro ao remover o campeonato.'
        );

    } finally {
        client.release();
    }
}
