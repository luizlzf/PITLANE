import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';
import {
    requireManager,
    deleteDiscordEvent
} from './auxiliares.js';

export async function criarTemporada(interaction) {
    if (!(await requireManager(interaction))) return;

    const nome = interaction.options.getString('nome');
    const ano = interaction.options.getInteger('ano');

    const result = await pool.query(
        `INSERT INTO championship_seasons
            (guild_id, name, year, created_by)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (guild_id, name, year) DO NOTHING
         RETURNING *`,
        [
            interaction.guildId,
            nome,
            ano,
            interaction.user.id
        ]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '⚠️ Já existe uma temporada com esse nome e ano.',
            ephemeral: true
        });
    }

    const temporada = result.rows[0];

    const embed = new EmbedBuilder()
        .setColor(0x27AE60)
        .setTitle('🏆 Temporada criada')
        .setDescription(
            `A temporada **${temporada.name}** foi criada com sucesso.`
        )
        .addFields(
            { name: 'Ano', value: String(temporada.year), inline: true },
            { name: 'ID', value: String(temporada.id), inline: true },
            { name: 'Status', value: 'Ativa', inline: true }
        )
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function removerTemporada(interaction) {
    if (!(await requireManager(interaction))) return;

    const temporadaId = interaction.options.getInteger('temporada');

    await interaction.deferReply({ ephemeral: true });

    const client = await pool.connect();
    let transactionStarted = false;
    let discordEventIds = [];

    try {
        // Garante que a coluna exista antes de consultar os eventos.
        await client.query(`
            ALTER TABLE championship_rounds
            ADD COLUMN IF NOT EXISTS discord_event_id TEXT
        `);

        await client.query('BEGIN');
        transactionStarted = true;

        const temporadaResult = await client.query(
            `SELECT *
             FROM championship_seasons
             WHERE id = $1 AND guild_id = $2
             FOR UPDATE`,
            [temporadaId, interaction.guildId]
        );

        if (!temporadaResult.rows.length) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return interaction.editReply(
                '❌ Temporada não encontrada.'
            );
        }

        const temporada = temporadaResult.rows[0];

        // Guarda os eventos oficiais do Discord antes de apagar as etapas.
        const eventsResult = await client.query(
            `SELECT cr.discord_event_id
             FROM championship_rounds cr
             INNER JOIN championships c
                ON c.id = cr.championship_id
             WHERE c.season_id = $1
               AND cr.discord_event_id IS NOT NULL`,
            [temporadaId]
        );

        discordEventIds = eventsResult.rows
            .map(row => row.discord_event_id)
            .filter(Boolean);

        // Apaga os resultados das etapas da temporada.
        await client.query(
            `DELETE FROM championship_results
             WHERE round_id IN (
                 SELECT cr.id
                 FROM championship_rounds cr
                 INNER JOIN championships c
                    ON c.id = cr.championship_id
                 WHERE c.season_id = $1
             )`,
            [temporadaId]
        );

        // Apaga os vínculos entre pilotos e equipes.
        await client.query(
            `DELETE FROM championship_team_drivers
             WHERE team_id IN (
                 SELECT ct.id
                 FROM championship_teams ct
                 INNER JOIN championships c
                    ON c.id = ct.championship_id
                 WHERE c.season_id = $1
             )`,
            [temporadaId]
        );

        // Apaga equipes.
        await client.query(
            `DELETE FROM championship_teams
             WHERE championship_id IN (
                 SELECT id
                 FROM championships
                 WHERE season_id = $1
             )`,
            [temporadaId]
        );

        // Apaga pilotos inscritos.
        await client.query(
            `DELETE FROM championship_drivers
             WHERE championship_id IN (
                 SELECT id
                 FROM championships
                 WHERE season_id = $1
             )`,
            [temporadaId]
        );

        // Apaga a tabela de pontuação personalizada.
        await client.query(
            `DELETE FROM championship_points
             WHERE championship_id IN (
                 SELECT id
                 FROM championships
                 WHERE season_id = $1
             )`,
            [temporadaId]
        );

        // Apaga as etapas.
        await client.query(
            `DELETE FROM championship_rounds
             WHERE championship_id IN (
                 SELECT id
                 FROM championships
                 WHERE season_id = $1
             )`,
            [temporadaId]
        );

        // Apaga os campeonatos.
        await client.query(
            `DELETE FROM championships
             WHERE season_id = $1`,
            [temporadaId]
        );

        // Apaga a temporada.
        await client.query(
            `DELETE FROM championship_seasons
             WHERE id = $1 AND guild_id = $2`,
            [temporadaId, interaction.guildId]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        // Exclui os eventos do Discord somente depois do COMMIT.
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
            .setTitle('🗑️ Temporada removida')
            .setDescription(
                `A temporada **${temporada.name} (${temporada.year})** foi removida.`
            )
            .addFields(
                {
                    name: 'Dados removidos',
                    value:
                        '• Campeonatos\n' +
                        '• Pilotos inscritos\n' +
                        '• Equipes e vínculos\n' +
                        '• Etapas\n' +
                        '• Resultados\n' +
                        '• Pontuações personalizadas',
                    inline: true
                },
                {
                    name: 'Eventos do Discord',
                    value: failedEvents === 0
                        ? 'Todos os eventos associados foram removidos.'
                        : `${failedEvents} evento(s) não puderam ser removidos.`,
                    inline: true
                }
            )
            .setTimestamp();

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error(
            '[PITLANE F1] Erro ao remover temporada:',
            error
        );

        return interaction.editReply(
            '❌ Ocorreu um erro ao remover a temporada. Nenhuma alteração parcial foi confirmada no banco de dados.'
        );

    } finally {
        client.release();
    }
}
