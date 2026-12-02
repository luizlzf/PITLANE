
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

async function getChampionship(championshipId, guildId) {
    const result = await query(
        `SELECT id, name, championship_type, status
         FROM championships
         WHERE id = $1 AND guild_id = $2`,
        [championshipId, guildId],
    );

    return result.rows[0] ?? null;
}

export default {
    data: new SlashCommandBuilder()
        .setName('eventos')
        .setDescription('Gerenciamento de eventos e campeonatos PITLANE.')

        // TEMPORADAS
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

        // CAMPEONATOS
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
        )

        // PILOTOS
        .addSubcommandGroup((group) =>
            group
                .setName('piloto')
                .setDescription('Gerenciar pilotos dos campeonatos.')
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('inscrever')
                        .setDescription('Inscrever um piloto em um campeonato.')
                        .addIntegerOption((option) =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato.')
                                .setRequired(true)
                                .setMinValue(1),
                        )
                        .addUserOption((option) =>
                            option
                                .setName('membro')
                                .setDescription('Membro que será inscrito.')
                                .setRequired(true),
                        ),
                )
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('listar')
                        .setDescription('Listar os pilotos de um campeonato.')
                        .addIntegerOption((option) =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato.')
                                .setRequired(true)
                                .setMinValue(1),
                        ),
                )
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('remover')
                        .setDescription('Remover um piloto de um campeonato.')
                        .addIntegerOption((option) =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato.')
                                .setRequired(true)
                                .setMinValue(1),
                        )
                        .addUserOption((option) =>
                            option
                                .setName('membro')
                                .setDescription('Piloto que será removido.')
                                .setRequired(true),
                        ),
                ),
        )

        // EQUIPES
        .addSubcommandGroup((group) =>
            group
                .setName('equipe')
                .setDescription('Gerenciar equipes dos campeonatos.')
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('criar')
                        .setDescription('Cadastrar uma equipe em um campeonato.')
                        .addIntegerOption((option) =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato.')
                                .setRequired(true)
                                .setMinValue(1),
                        )
                        .addStringOption((option) =>
                            option
                                .setName('nome')
                                .setDescription('Nome da equipe.')
                                .setRequired(true)
                                .setMaxLength(100),
                        ),
                )
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('listar')
                        .setDescription('Listar equipes de um campeonato.')
                        .addIntegerOption((option) =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato.')
                                .setRequired(true)
                                .setMinValue(1),
                        ),
                ),
        ),

    async execute(interaction) {
        const group = interaction.options.getSubcommandGroup();
        const subcommand = interaction.options.getSubcommand();

        try {
            // CRIAR TEMPORADA
            if (group === 'temporada' && subcommand === 'criar') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const name = interaction.options.getString('nome');
                const year = interaction.options.getInteger('ano');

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

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏁 Temporada criada!')
                    .setDescription(
                        `A temporada **${name}** foi cadastrada com sucesso.`,
                    )
                    .addFields(
                        {
                            name: 'Identificação',
                            value: `#${result.rows[0].id}`,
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

                return interaction.reply({ embeds: [embed] });
            }

            // CRIAR CAMPEONATO
            if (group === 'campeonato' && subcommand === 'criar') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const name = interaction.options.getString('nome');
                const seasonId = interaction.options.getInteger('temporada');
                const type = interaction.options.getString('tipo');

                const season = await query(
                    `SELECT id, name, year, status
                     FROM championship_seasons
                     WHERE id = $1 AND guild_id = $2`,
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
                    [seasonId, interaction.guildId, name, type],
                );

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
                            value: `#${result.rows[0].id}`,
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
                        },
                    )
                    .setFooter({
                        text: 'PITLANE F1 • Organização',
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            // LISTAR CAMPEONATOS
            if (group === 'campeonato' && subcommand === 'listar') {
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
                        : `⚪ ${championship.status}`;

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
                    .setDescription(description.slice(0, 4000))
                    .setFooter({
                        text: `${result.rows.length} campeonato(s) cadastrado(s)`,
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            // INSCREVER PILOTO
            if (group === 'piloto' && subcommand === 'inscrever') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const member = interaction.options.getUser('membro');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId,
                );

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado neste servidor.',
                        ephemeral: true,
                    });
                }

                if (championship.status !== 'active') {
                    return interaction.reply({
                        content: '⚠️ Não é possível inscrever pilotos em um campeonato encerrado.',
                        ephemeral: true,
                    });
                }

                const guildMember = await interaction.guild.members.fetch(member.id);

                const result = await query(
                    `INSERT INTO championship_drivers
                        (championship_id, guild_id, user_id, display_name)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (championship_id, user_id)
                     DO NOTHING
                     RETURNING id`,
                    [
                        championshipId,
                        interaction.guildId,
                        member.id,
                        guildMember.displayName,
                    ],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: `⚠️ ${member} já está inscrito nesse campeonato.`,
                        ephemeral: true,
                    });
                }

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏁 Piloto inscrito!')
                    .setDescription(
                        `${member} foi inscrito no campeonato **${championship.name}**.`,
                    )
                    .addFields({
                        name: 'Identificação do campeonato',
                        value: `#${championship.id}`,
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            // LISTAR PILOTOS
            if (group === 'piloto' && subcommand === 'listar') {
                const championshipId = interaction.options.getInteger('campeonato');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId,
                );

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado neste servidor.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `SELECT id, user_id, display_name, registered_at
                     FROM championship_drivers
                     WHERE championship_id = $1
                       AND guild_id = $2
                     ORDER BY display_name ASC`,
                    [championshipId, interaction.guildId],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: `Ainda não há pilotos inscritos em **${championship.name}**.`,
                        ephemeral: true,
                    });
                }

                const description = result.rows.map((driver, index) => {
                    return `**${index + 1}.** <@${driver.user_id}> — ${driver.display_name}`;
                }).join('\n');

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle(`🏎️ Pilotos — ${championship.name}`)
                    .setDescription(description.slice(0, 4000))
                    .setFooter({
                        text: `${result.rows.length} piloto(s) inscrito(s)`,
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            // REMOVER PILOTO
            if (group === 'piloto' && subcommand === 'remover') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const member = interaction.options.getUser('membro');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId,
                );

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado neste servidor.',
                        ephemeral: true,
                    });
                }

                const driverResult = await query(
                    `SELECT id, display_name
                     FROM championship_drivers
                     WHERE championship_id = $1
                       AND guild_id = $2
                       AND user_id = $3`,
                    [championshipId, interaction.guildId, member.id],
                );

                if (!driverResult.rows.length) {
                    return interaction.reply({
                        content: '❌ Esse piloto não está inscrito no campeonato.',
                        ephemeral: true,
                    });
                }

                const driver = driverResult.rows[0];

                const results = await query(
                    `SELECT cr.id
                     FROM championship_results cr
                     INNER JOIN championship_rounds rd
                        ON rd.id = cr.round_id
                     WHERE rd.championship_id = $1
                       AND cr.driver_id = $2`,
                    [championshipId, driver.id],
                );

                if (results.rows.length) {
                    return interaction.reply({
                        content: '⚠️ Não é possível remover esse piloto porque ele já possui resultados registrados.',
                        ephemeral: true,
                    });
                }

                await query(
                    `DELETE FROM championship_team_drivers
                     WHERE driver_id = $1`,
                    [driver.id],
                );

                await query(
                    `DELETE FROM championship_drivers
                     WHERE id = $1`,
                    [driver.id],
                );

                return interaction.reply({
                    content: `✅ O piloto **${driver.display_name}** foi removido do campeonato **${championship.name}**.`,
                });
            }

            // CRIAR EQUIPE
            if (group === 'equipe' && subcommand === 'criar') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const name = interaction.options.getString('nome');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId,
                );

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado neste servidor.',
                        ephemeral: true,
                    });
                }

                if (championship.championship_type !== 'team') {
                    return interaction.reply({
                        content: '⚠️ Esse campeonato não utiliza o formato por equipes.',
                        ephemeral: true,
                    });
                }

                if (championship.status !== 'active') {
                    return interaction.reply({
                        content: '⚠️ Não é possível cadastrar equipes em um campeonato encerrado.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `INSERT INTO championship_teams
                        (championship_id, name)
                     VALUES ($1, $2)
                     ON CONFLICT (championship_id, name)
                     DO NOTHING
                     RETURNING id`,
                    [championshipId, name],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: '⚠️ Essa equipe já está cadastrada nesse campeonato.',
                        ephemeral: true,
                    });
                }

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏎️ Equipe cadastrada!')
                    .setDescription(
                        `A equipe **${name}** foi cadastrada no campeonato **${championship.name}**.`,
                    )
                    .addFields({
                        name: 'Identificação',
                        value: `#${result.rows[0].id}`,
                    })
                    .setFooter({
                        text: 'PITLANE F1 • Organização',
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            // LISTAR EQUIPES
            if (group === 'equipe' && subcommand === 'listar') {
                const championshipId = interaction.options.getInteger('campeonato');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId,
                );

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado neste servidor.',
                        ephemeral: true,
                    });
                }

                if (championship.championship_type !== 'team') {
                    return interaction.reply({
                        content: '⚠️ Esse campeonato não utiliza o formato por equipes.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `SELECT id, name
                     FROM championship_teams
                     WHERE championship_id = $1
                     ORDER BY name ASC`,
                    [championshipId],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: `Ainda não existem equipes cadastradas em **${championship.name}**.`,
                        ephemeral: true,
                    });
                }

                const description = result.rows.map((team) => {
                    return `**#${team.id} — ${team.name}**`;
                }).join('\n');

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle(`🏎️ Equipes — ${championship.name}`)
                    .setDescription(description.slice(0, 4000))
                    .setFooter({
                        text: `${result.rows.length} equipe(s) cadastrada(s)`,
                    })
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

        } catch (error) {
            console.error('[PITLANE F1] Erro no comando eventos:', error);

            const errorMessage = {
                content: '❌ Ocorreu um erro ao executar essa operação. Confira os logs do bot.',
                ephemeral: true,
            };

            if (interaction.replied || interaction.deferred) {
                return interaction.followUp(errorMessage);
            }

            return interaction.reply(errorMessage);
        }
    },
};
