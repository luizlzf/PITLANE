
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';

const MANAGER_ROLE = '🎪 Diretor de Eventos';

function isManager(interaction) {
    return interaction.member?.roles?.cache?.some(
        role => role.name === MANAGER_ROLE
    ) ?? false;
}

// CONFIGURAR PONTUAÇÃO
export async function configurarPontuacao(interaction) {
    try {
        if (!isManager(interaction)) {
            return interaction.reply({
                content: `Você precisa do cargo **${MANAGER_ROLE}** para configurar a pontuação.`,
                ephemeral: true
            });
        }

        const campeonatoId = interaction.options.getInteger('campeonato');
        const position = interaction.options.getInteger('posicao');
        const points = interaction.options.getNumber('pontos');

        const championshipResult = await pool.query(
            `SELECT id, name
             FROM championships
             WHERE id = $1 AND guild_id = $2`,
            [campeonatoId, interaction.guildId]
        );

        if (!championshipResult.rows.length) {
            return interaction.reply({
                content: '❌ Campeonato não encontrado neste servidor.',
                ephemeral: true
            });
        }

        const championship = championshipResult.rows[0];

        await pool.query(
            `INSERT INTO championship_points
                (championship_id, position, points)
             VALUES ($1, $2, $3)
             ON CONFLICT (championship_id, position)
             DO UPDATE SET points = EXCLUDED.points`,
            [campeonatoId, position, points]
        );

        const embed = new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle('🏆 Pontuação configurada')
            .setDescription(
                `A pontuação do campeonato **${championship.name}** foi atualizada.`
            )
            .addFields(
                {
                    name: 'Posição',
                    value: `${position}º lugar`,
                    inline: true
                },
                {
                    name: 'Pontos',
                    value: `${points}`,
                    inline: true
                }
            )
            .setFooter({
                text: 'PITLANE F1 • Sistema de Campeonatos'
            })
            .setTimestamp();

        return interaction.reply({
            embeds: [embed]
        });

    } catch (error) {
        console.error('[EVENTOS - CONFIGURAR PONTUAÇÃO]', error);

        const response = {
            content: '❌ Ocorreu um erro ao configurar a pontuação.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(response);
        }

        return interaction.reply(response);
    }
}

// CONSULTAR PONTUAÇÃO
export async function consultarPontuacao(interaction) {
    try {
        const campeonatoId = interaction.options.getInteger('campeonato');

        const championshipResult = await pool.query(
            `SELECT id, name
             FROM championships
             WHERE id = $1 AND guild_id = $2`,
            [campeonatoId, interaction.guildId]
        );

        if (!championshipResult.rows.length) {
            return interaction.reply({
                content: '❌ Campeonato não encontrado neste servidor.',
                ephemeral: true
            });
        }

        const championship = championshipResult.rows[0];

        const result = await pool.query(
            `SELECT position, points
             FROM championship_points
             WHERE championship_id = $1
             ORDER BY position ASC`,
            [campeonatoId]
        );

        if (!result.rows.length) {
            return interaction.reply({
                content: 'Ainda não existe uma tabela de pontuação configurada para esse campeonato.',
                ephemeral: true
            });
        }

        const table = result.rows.map(item =>
            `**${item.position}º lugar:** ${Number(item.points)} pontos`
        ).join('\n');

        const embed = new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle('🏆 Tabela de pontuação')
            .setDescription(
                `**Campeonato:** ${championship.name}\n\n${table}`
            )
            .setFooter({
                text: 'PITLANE F1 • Sistema de Campeonatos'
            })
            .setTimestamp();

        return interaction.reply({
            embeds: [embed]
        });

    } catch (error) {
        console.error('[EVENTOS - CONSULTAR PONTUAÇÃO]', error);

        const response = {
            content: '❌ Ocorreu um erro ao consultar a pontuação.',
            ephemeral: true
        };

        if (interaction.replied || interaction.deferred) {
            return interaction.followUp(response);
        }

        return interaction.reply(response);
    }
}
