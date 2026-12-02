import {
    SlashCommandBuilder,
    EmbedBuilder
} from 'discord.js';

import { pool } from '../database/database.js';

const MANAGER_ROLE = '🎪 Diretor de Eventos';

export default {
    data: new SlashCommandBuilder()
        .setName('resultados')
        .setDescription('Gerenciamento dos resultados dos campeonatos')

        .addSubcommand(command =>
            command
                .setName('registrar')
                .setDescription('Registrar o resultado de um piloto em uma etapa')

                .addIntegerOption(option =>
                    option
                        .setName('etapa')
                        .setDescription('ID da etapa')
                        .setRequired(true)
                )

                .addUserOption(option =>
                    option
                        .setName('piloto')
                        .setDescription('Piloto participante')
                        .setRequired(true)
                )

                .addIntegerOption(option =>
                    option
                        .setName('posicao')
                        .setDescription('Posição final do piloto')
                        .setMinValue(1)
                        .setRequired(true)
                )

                .addBooleanOption(option =>
                    option
                        .setName('presente')
                        .setDescription('O piloto compareceu?')
                        .setRequired(true)
                )

                .addBooleanOption(option =>
                    option
                        .setName('atrasado')
                        .setDescription('O piloto chegou atrasado?')
                        .setRequired(true)
                )

                .addStringOption(option =>
                    option
                        .setName('observacoes')
                        .setDescription('Observações sobre o resultado')
                        .setMaxLength(500)
                        .setRequired(false)
                )
        ),

    async execute(interaction) {
        try {
            // VERIFICAR RESPONSÁVEL
            const hasPermission = interaction.member.roles.cache.some(
                role => role.name === MANAGER_ROLE
            );

            if (!hasPermission) {
                return interaction.reply({
                    content: `Você precisa do cargo **${MANAGER_ROLE}** para registrar resultados.`,
                    ephemeral: true
                });
            }

            const roundId = interaction.options.getInteger('etapa');
            const user = interaction.options.getUser('piloto');
            const position = interaction.options.getInteger('posicao');
            const present = interaction.options.getBoolean('presente');
            const late = interaction.options.getBoolean('atrasado');
            const observations =
                interaction.options.getString('observacoes') || null;

            // BUSCAR ETAPA E CAMPEONATO
            const roundResult = await pool.query(
                `SELECT
                    r.id AS round_id,
                    r.name AS round_name,
                    r.round_number,
                    r.championship_id,
                    r.status AS round_status,
                    c.name AS championship_name,
                    c.championship_type
                 FROM championship_rounds r
                 JOIN championships c
                    ON c.id = r.championship_id
                 WHERE r.id = $1
                   AND c.guild_id = $2`,
                [roundId, interaction.guildId]
            );

            if (!roundResult.rows.length) {
                return interaction.reply({
                    content: 'Etapa não encontrada neste servidor.',
                    ephemeral: true
                });
            }

            const round = roundResult.rows[0];

            if (round.round_status === 'finished') {
                return interaction.reply({
                    content: 'Essa etapa já foi encerrada.',
                    ephemeral: true
                });
            }

            // BUSCAR PILOTO INSCRITO
            const driverResult = await pool.query(
                `SELECT id, display_name
                 FROM championship_drivers
                 WHERE championship_id = $1
                   AND user_id = $2`,
                [round.championship_id, user.id]
            );

            if (!driverResult.rows.length) {
                return interaction.reply({
                    content: 'Esse piloto não está inscrito no campeonato.',
                    ephemeral: true
                });
            }

            const driver = driverResult.rows[0];

            // VERIFICAR RESULTADO DUPLICADO
            const existingResult = await pool.query(
                `SELECT id
                 FROM championship_results
                 WHERE round_id = $1
                   AND driver_id = $2`,
                [roundId, driver.id]
            );

            if (existingResult.rows.length) {
                return interaction.reply({
                    content: 'Esse piloto já possui resultado registrado nesta etapa.',
                    ephemeral: true
                });
            }

            // BUSCAR EQUIPE DO PILOTO
            let teamId = null;
            let teamName = null;

            if (round.championship_type === 'team') {
                const teamResult = await pool.query(
                    `SELECT t.id, t.name
                     FROM championship_team_drivers td
                     JOIN championship_teams t
                        ON t.id = td.team_id
                     WHERE td.driver_id = $1
                       AND t.championship_id = $2`,
                    [driver.id, round.championship_id]
                );

                if (teamResult.rows.length) {
                    teamId = teamResult.rows[0].id;
                    teamName = teamResult.rows[0].name;
                }
            }

            // BUSCAR PONTUAÇÃO CONFIGURADA
            let points = 0;

            if (present) {
                const pointsResult = await pool.query(
                    `SELECT points
                     FROM championship_points
                     WHERE championship_id = $1
                       AND position = $2`,
                    [round.championship_id, position]
                );

                if (pointsResult.rows.length) {
                    points = Number(pointsResult.rows[0].points);
                }
            }

            // REGISTRAR RESULTADO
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
                    teamId,
                    position,
                    points,
                    present,
                    late,
                    observations,
                    interaction.user.id
                ]
            );

            // CONFIRMAR REGISTRO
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
                        value: teamName || 'Não se aplica',
                        inline: true
                    }
                )
                .setFooter({
                    text: `Registro #${result.rows[0].id}`
                })
                .setTimestamp();

            if (observations) {
                embed.addFields({
                    name: 'Observações',
                    value: observations
                });
            }

            return interaction.reply({
                embeds: [embed]
            });

        } catch (error) {
            console.error('[RESULTADOS]', error);

            const message = {
                content: 'Erro ao registrar o resultado. Verifique os logs do bot.',
                ephemeral: true
            };

            if (interaction.replied || interaction.deferred) {
                return interaction.followUp(message);
            }

            return interaction.reply(message);
        }
    }
};
