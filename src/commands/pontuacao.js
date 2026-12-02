import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import { pool } from '../database/database.js';

const CARGO_GESTOR = '🎪 Diretor de Eventos';

export default {
    data: new SlashCommandBuilder()
        .setName('pontuacao')
        .setDescription('Gerencia a pontuação dos campeonatos')
        
        .addSubcommand(subcommand =>
            subcommand
                .setName('configurar')
                .setDescription('Define os pontos de uma posição')
                .addIntegerOption(option =>
                    option
                        .setName('campeonato')
                        .setDescription('ID do campeonato')
                        .setRequired(true)
                        .setMinValue(1)
                )
                .addIntegerOption(option =>
                    option
                        .setName('posicao')
                        .setDescription('Posição do piloto')
                        .setRequired(true)
                        .setMinValue(1)
                )
                .addNumberOption(option =>
                    option
                        .setName('pontos')
                        .setDescription('Quantidade de pontos')
                        .setRequired(true)
                        .setMinValue(0)
                )
        )

        .addSubcommand(subcommand =>
            subcommand
                .setName('consultar')
                .setDescription('Consulta a tabela de pontuação')
                .addIntegerOption(option =>
                    option
                        .setName('campeonato')
                        .setDescription('ID do campeonato')
                        .setRequired(true)
                        .setMinValue(1)
                )
        ),

    async execute(interaction) {
        const subcommand = interaction.options.getSubcommand();

        const cargoGestor = interaction.guild.roles.cache.find(
            role => role.name === CARGO_GESTOR
        );

        if (!cargoGestor || !interaction.member.roles.cache.has(cargoGestor.id)) {
            return interaction.reply({
                content: `Você precisa do cargo **${CARGO_GESTOR}** para utilizar esse comando.`,
                ephemeral: true
            });
        }

        try {
            const campeonatoId = interaction.options.getInteger('campeonato');

            const campeonatoResult = await pool.query(
                `SELECT id, name, championship_type
                 FROM championships
                 WHERE id = $1 AND guild_id = $2`,
                [campeonatoId, interaction.guildId]
            );

            if (campeonatoResult.rowCount === 0) {
                return interaction.reply({
                    content: 'Campeonato não encontrado neste servidor.',
                    ephemeral: true
                });
            }

            const campeonato = campeonatoResult.rows[0];

            if (subcommand === 'configurar') {
                const posicao = interaction.options.getInteger('posicao');
                const pontos = interaction.options.getNumber('pontos');

                await pool.query(
                    `INSERT INTO championship_points
                        (championship_id, position, points)
                     VALUES ($1, $2, $3)
                     ON CONFLICT (championship_id, position)
                     DO UPDATE SET points = EXCLUDED.points`,
                    [campeonatoId, posicao, pontos]
                );

                const embed = new EmbedBuilder()
                    .setColor('#E10600')
                    .setTitle('🏆 Pontuação configurada')
                    .setDescription(
                        `A pontuação do campeonato **${campeonato.name}** foi atualizada.`
                    )
                    .addFields(
                        {
                            name: 'Posição',
                            value: `${posicao}º lugar`,
                            inline: true
                        },
                        {
                            name: 'Pontos',
                            value: `${pontos}`,
                            inline: true
                        }
                    )
                    .setFooter({
                        text: 'PITLANE F1 • Sistema de Campeonatos'
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            if (subcommand === 'consultar') {
                const resultado = await pool.query(
                    `SELECT position, points
                     FROM championship_points
                     WHERE championship_id = $1
                     ORDER BY position ASC`,
                    [campeonatoId]
                );

                if (resultado.rowCount === 0) {
                    return interaction.reply({
                        content: 'Ainda não existe uma tabela de pontuação configurada para esse campeonato.',
                        ephemeral: true
                    });
                }

                const tabela = resultado.rows.map(item =>
                    `**${item.position}º lugar:** ${Number(item.points)} pontos`
                ).join('\n');

                const embed = new EmbedBuilder()
                    .setColor('#E10600')
                    .setTitle('🏆 Tabela de pontuação')
                    .setDescription(
                        `**Campeonato:** ${campeonato.name}\n\n${tabela}`
                    )
                    .setFooter({
                        text: 'PITLANE F1 • Sistema de Campeonatos'
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

        } catch (error) {
            console.error('[PONTUACAO]', error);

            return interaction.reply({
                content: 'Ocorreu um erro ao processar a pontuação.',
                ephemeral: true
            });
        }
    }
};
