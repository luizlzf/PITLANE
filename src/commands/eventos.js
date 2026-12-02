
import {
    SlashCommandBuilder,
    EmbedBuilder,
} from 'discord.js';

import { query } from '../database/database.js';

const DIRECTOR_ROLE = '🎪 Diretor de Eventos';

function hasDirectorRole(interaction) {
    return interaction.member.roles?.cache?.some(
        (role) => role.name === DIRECTOR_ROLE,
    ) ?? false;
}

function createPermissionMessage() {
    return {
        content: '⛔ Você precisa do cargo 🎪 Diretor de Eventos para utilizar essa função.',
        ephemeral: true,
    };
}

export default {
    data: new SlashCommandBuilder()
        .setName('eventos')
        .setDescription('Gerenciamento de eventos e campeonatos PITLANE.')

        .addSubcommandGroup((group) =>
            group
                .setName('temporada')
                .setDescription('Gerenciar temporadas.')

                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('criar')
                        .setDescription('Criar uma nova temporada.')
                        .addStringOption((option) =>
                            option
                                .setName('nome')
                                .setDescription('Nome da temporada.')
                                .setRequired(true)
                                .setMaxLength(100),
                        )
                        .addIntegerOption((option) =>
                            option
                                .setName('ano')
                                .setDescription('Ano da temporada.')
                                .setRequired(true)
                                .setMinValue(2020)
                                .setMaxValue(2100),
                        ),
                ),
        )

        .addSubcommandGroup((group) =>
            group
                .setName('campeonato')
                .setDescription('Gerenciar campeonatos.')

                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('criar')
                        .setDescription('Criar um campeonato.')
                        .addStringOption((option) =>
                            option
                                .setName('nome')
                                .setDescription('Nome do campeonato.')
                                .setRequired(true)
                                .setMaxLength(100),
                        )
                        .addIntegerOption((option) =>
                            option
                                .setName('temporada')
                                .setDescription('ID da temporada.')
                                .setRequired(true)
                                .setMinValue(1),
                        )
                        .addStringOption((option) =>
                            option
                                .setName('tipo')
                                .setDescription('Formato do campeonato.')
                                .setRequired(true)
                                .addChoices(
                                    {
                                        name: 'Individual (Solo)',
                                        value: 'solo',
                                    },
                                    {
                                        name: 'Por equipes',
                                        value: 'team',
                                    },
                                ),
                        ),
                )

                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('listar')
                        .setDescription('Listar campeonatos cadastrados.'),
                ),
        ),

    async execute(interaction) {
        const group = interaction.options.getSubcommandGroup();
        const subcommand = interaction.options.getSubcommand();

        // Criação de temporada
        if (group === 'temporada' && subcommand === 'criar') {
            if (!hasDirectorRole(interaction)) {
                return interaction.reply(createPermissionMessage());
            }

            const name = interaction.options.getString('nome');
            const year = interaction.options.getInteger('ano');

            try {
                const result = await query(
                    `INSERT INTO championship_seasons
                        (guild_id, name, year, created_by)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (guild_id, name, year)
                     DO NOTHING
                     RETURNING id`,
                    [
                        interaction.guildId,
                        name,
                        year,
                        interaction.user.id,
                    ],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: '⚠️ Essa temporada já está cadastrada.',
                        ephemeral: true,
                    });
                }

                const seasonId = result.rows[0].id;

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏁 Temporada criada!')
                    .setDescription(
                        `A temporada **${name}** foi cadastrada com sucesso.`,
                    )
                    .addFields(
                        {
                            name: 'Identificação',
                            value: `#${seasonId}`,
                            inline: true,
                        },
                        {
                            name: 'Ano',
                            value: String(year),
                            inline: true,
                        },
                        {
                            name: 'Status',
                            value: '🟢 Ativa',
                            inline: true,
                        },
                    )
                    .setFooter({
                        text: 'PITLANE F1 • Organização',
                    })
                    .setTimestamp();

                return interaction.reply({
                    embeds: [embed],
                });
            } catch (error) {
                console.error(
                    '[PITLANE F1] Erro ao criar temporada:',
                    error,
                );

                return interaction.reply({
                    content: '❌ Não foi possível criar a temporada.',
                    ephemeral: true,
                });
            }
        }

        // Criação de campeonato
        if (group === 'campeonato' && subcommand === 'criar') {
            if (!hasDirectorRole(interaction)) {
                return interaction.reply(createPermissionMessage());
            }

            const name = interaction.options.getString('nome');
            const seasonId = interaction.options.getInteger('temporada');
            const type = interaction.options.getString('tipo');

            try {
                const season = await query(
                    `SELECT id, name, year, status
                     FROM championship_seasons
                     WHERE id = $1
                       AND guild_id = $2`,
                    [seasonId, interaction.guildId],
                );

                if (!season.rows.length) {
                    return interaction.reply({
                        content: '❌ Temporada não encontrada neste servidor.',
                        ephemeral: true,
                    });
                }

                if (season.rows[0].status !== 'active') {
                    return interaction.reply({
                        content: '⚠️ Essa temporada não está ativa.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `INSERT INTO championships
                        (season_id, guild_id, name, championship_type)
                     VALUES ($1, $2, $3, $4)
                     RETURNING id`,
                    [
                        seasonId,
                        interaction.guildId,
                        name,
                        type,
                    ],
                );

                const championshipId = result.rows[0].id;

                const typeName = type === 'solo'
                    ? 'Individual (Solo)'
                    : 'Por equipes';

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏆 Campeonato criado!')
                    .setDescription(
                        `O campeonato **${name}** foi cadastrado.`,
                    )
                    .addFields(
                        {
                            name: 'Identificação',
                            value: `#${championshipId}`,
                            inline: true,
                        },
                        {
                            name: 'Formato',
                            value: typeName,
                            inline: true,
                        },
                        {
                            name: 'Temporada',
                            value: `${season.rows[0].name} (${season.rows[0].year})`,
                            inline: false,
                        },
                    )
                    .setFooter({
                        text: 'PITLANE F1 • Organização',
                    })
                    .setTimestamp();

                return interaction.reply({
                    embeds: [embed],
                });
            } catch (error) {
                console.error(
                    '[PITLANE F1] Erro ao criar campeonato:',
                    error,
                );

                return interaction.reply({
                    content: '❌ Não foi possível criar o campeonato.',
                    ephemeral: true,
                });
            }
        }

        // Listagem de campeonatos
        if (group === 'campeonato' && subcommand === 'listar') {
            try {
                const result = await query(
                    `SELECT
                        c.id,
                        c.name,
                        c.championship_type,
                        c.status,
                        s.name AS season_name,
                        s.year AS season_year
                     FROM championships c
                     INNER JOIN championship_seasons s
                        ON s.id = c.season_id
                     WHERE c.guild_id = $1
                     ORDER BY c.id DESC`,
                    [interaction.guildId],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: 'Ainda não existem campeonatos cadastrados.',
                        ephemeral: true,
                    });
                }

                const description = result.rows.map((championship) => {
                    const type = championship.championship_type === 'solo'
                        ? 'Individual'
                        : 'Por equipes';

                    const status = championship.status === 'active'
                        ? '🟢 Ativo'
                        : '⚪ ' + championship.status;

                    return [
                        `**#${championship.id} — ${championship.name}**`,
                        `Formato: ${type}`,
                        `Temporada: ${championship.season_name} (${championship.season_year})`,
                        `Status: ${status}`,
                    ].join('\n');
                }).join('\n\n');

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏆 Campeonatos PITLANE F1')
                    .setDescription(description)
                    .setFooter({
                        text: `${result.rows.length} campeonato(s) cadastrado(s)`,
                    })
                    .setTimestamp();

                return interaction.reply({
                    embeds: [embed],
                });
            } catch (error) {
                console.error(
                    '[PITLANE F1] Erro ao listar campeonatos:',
                    error,
                );

                return interaction.reply({
                    content: '❌ Não foi possível listar os campeonatos.',
                    ephemeral: true,
                });
            }
        }
    },
};
                                          
