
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
                                    { name: 'Individual (Solo)', value: 'solo' },
                                    { name: 'Por equipes', value: 'team' },
                                ),
                        ),
                )
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('listar')
                        .setDescription('Listar campeonatos cadastrados.'),
                ),
        )

        .addSubcommandGroup((group) =>
            group
                .setName('piloto')
                .setDescription('Gerenciar pilotos dos campeonatos.')
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('inscrever')
                        .setDescription('Inscrever um piloto.')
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
                        .setDescription('Listar pilotos de um campeonato.')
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
                        .setDescription('Remover um piloto do campeonato.')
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

        .addSubcommandGroup((group) =>
            group
                .setName('equipe')
                .setDescription('Gerenciar equipes.')
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('criar')
                        .setDescription('Cadastrar uma equipe.')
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
                        .setDescription('Listar equipes.')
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
                        .setName('vincular')
                        .setDescription('Vincular piloto a uma equipe.')
                        .addIntegerOption((option) =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato.')
                                .setRequired(true)
                                .setMinValue(1),
                        )
                        .addIntegerOption((option) =>
                            option
                                .setName('equipe')
                                .setDescription('ID da equipe.')
                                .setRequired(true)
                                .setMinValue(1),
                        )
                        .addUserOption((option) =>
                            option
                                .setName('membro')
                                .setDescription('Piloto que será vinculado.')
                                .setRequired(true),
                        ),
                )
                .addSubcommand((subcommand) =>
                    subcommand
                        .setName('desvincular')
                        .setDescription('Remover um piloto de uma equipe.')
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
                                .setDescription('Piloto que será desvinculado.')
                                .setRequired(true),
                        ),
                ),
        ),

    async execute(interaction) {
        const group = interaction.options.getSubcommandGroup();
        const subcommand = interaction.options.getSubcommand();

        try {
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
                    [interaction.guildId, name, year, interaction.user.id],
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
                    .setDescription(`A temporada **${name}** foi cadastrada.`)
                    .addFields(
                        { name: 'Identificação', value: `#${result.rows[0].id}`, inline: true },
                        { name: 'Ano', value: String(year), inline: true },
                    )
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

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

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏆 Campeonato criado!')
                    .setDescription(`O campeonato **${name}** foi cadastrado.`)
                    .addFields(
                        { name: 'Identificação', value: `#${result.rows[0].id}`, inline: true },
                        { name: 'Formato', value: type === 'solo' ? 'Individual' : 'Por equipes', inline: true },
                        { name: 'Temporada', value: `${season.rows[0].name} (${season.rows[0].year})` },
                    )
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            if (group === 'campeonato' && subcommand === 'listar') {
                const result = await query(
                    `SELECT c.id, c.name, c.championship_type, c.status,
                            s.name AS season_name, s.year AS season_year
                     FROM championships c
                     INNER JOIN championship_seasons s ON s.id = c.season_id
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

                const description = result.rows.map((c) =>
                    `**#${c.id} — ${c.name}**\nFormato: ${c.championship_type === 'solo' ? 'Individual' : 'Por equipes'}\nTemporada: ${c.season_name} (${c.season_year})\nStatus: ${c.status}`,
                ).join('\n\n');

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏆 Campeonatos PITLANE F1')
                    .setDescription(description.slice(0, 4000))
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            if (group === 'piloto' && subcommand === 'inscrever') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const member = interaction.options.getUser('membro');

                const championship = await getChampionship(championshipId, interaction.guildId);

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado.',
                        ephemeral: true,
                    });
                }

                if (championship.status !== 'active') {
                    return interaction.reply({
                        content: '⚠️ Campeonato encerrado.',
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
                    [championshipId, interaction.guildId, member.id, guildMember.displayName],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: `⚠️ ${member} já está inscrito nesse campeonato.`,
                        ephemeral: true,
                    });
                }

                return interaction.reply({
                    content: `🏁 ${member} foi inscrito no campeonato **${championship.name}**!`,
                });
            }

            if (group === 'piloto' && subcommand === 'listar') {
                const championshipId = interaction.options.getInteger('campeonato');
                const championship = await getChampionship(championshipId, interaction.guildId);

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `SELECT id, user_id, display_name
                     FROM championship_drivers
                     WHERE championship_id = $1 AND guild_id = $2
                     ORDER BY display_name ASC`,
                    [championshipId, interaction.guildId],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: `Ainda não há pilotos inscritos em **${championship.name}**.`,
                        ephemeral: true,
                    });
                }

                const description = result.rows.map((driver, index) =>
                    `**${index + 1}.** <@${driver.user_id}> — ${driver.display_name}`,
                ).join('\n');

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle(`🏎️ Pilotos — ${championship.name}`)
                    .setDescription(description.slice(0, 4000))
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }
            
            if (group === 'piloto' && subcommand === 'remover') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const member = interaction.options.getUser('membro');

                const championship = await getChampionship(championshipId, interaction.guildId);

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado.',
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
                        content: '❌ Piloto não encontrado nesse campeonato.',
                        ephemeral: true,
                    });
                }

                const driver = driverResult.rows[0];

                const results = await query(
                    `SELECT cr.id
                     FROM championship_results cr
                     INNER JOIN championship_rounds rd ON rd.id = cr.round_id
                     WHERE rd.championship_id = $1 AND cr.driver_id = $2`,
                    [championshipId, driver.id],
                );

                if (results.rows.length) {
                    return interaction.reply({
                        content: '⚠️ Não é possível remover esse piloto porque ele já possui resultados registrados.',
                        ephemeral: true,
                    });
                }

                await query(
                    `DELETE FROM championship_team_drivers WHERE driver_id = $1`,
                    [driver.id],
                );

                await query(
                    `DELETE FROM championship_drivers WHERE id = $1`,
                    [driver.id],
                );

                return interaction.reply({
                    content: `✅ **${driver.display_name}** foi removido do campeonato **${championship.name}**.`,
                });
            }

            if (group === 'equipe' && subcommand === 'criar') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const name = interaction.options.getString('nome');

                const championship = await getChampionship(championshipId, interaction.guildId);

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado.',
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
                        content: '⚠️ Campeonato encerrado.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `INSERT INTO championship_teams (championship_id, name)
                     VALUES ($1, $2)
                     ON CONFLICT (championship_id, name)
                     DO NOTHING
                     RETURNING id`,
                    [championshipId, name],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: '⚠️ Essa equipe já está cadastrada.',
                        ephemeral: true,
                    });
                }

                return interaction.reply({
                    content: `🏎️ Equipe **${name}** cadastrada com sucesso! ID: **#${result.rows[0].id}**.`,
                });
            }

            if (group === 'equipe' && subcommand === 'listar') {
                const championshipId = interaction.options.getInteger('campeonato');
                const championship = await getChampionship(championshipId, interaction.guildId);

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado.',
                        ephemeral: true,
                    });
                }

                if (championship.championship_type !== 'team') {
                    return interaction.reply({
                        content: '⚠️ Esse campeonato não utiliza equipes.',
                        ephemeral: true,
                    });
                }

                const result = await query(
                    `SELECT t.id, t.name,
                            COUNT(td.driver_id)::int AS driver_count
                     FROM championship_teams t
                     LEFT JOIN championship_team_drivers td ON td.team_id = t.id
                     WHERE t.championship_id = $1
                     GROUP BY t.id, t.name
                     ORDER BY t.name ASC`,
                    [championshipId],
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: `Ainda não existem equipes em **${championship.name}**.`,
                        ephemeral: true,
                    });
                }

                const description = result.rows.map((team) =>
                    `**#${team.id} — ${team.name}**\nPilotos vinculados: ${team.driver_count}`,
                ).join('\n\n');

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle(`🏎️ Equipes — ${championship.name}`)
                    .setDescription(description.slice(0, 4000))
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            if (group === 'equipe' && subcommand === 'vincular') {
                if (!hasDirectorRole(interaction)) {
                    return interaction.reply(createPermissionMessage());
                }

                const championshipId = interaction.options.getInteger('campeonato');
                const teamId = interaction.options.getInteger('equipe');
                const member = interaction.options.getUser('membro');

                const championship = await getChampionship(championshipId, interaction.guildId);

                if (!championship) {
                    return interaction.reply({
                        content: '❌ Campeonato não encontrado.',
                        ephemeral: true,
                    });
                }

                if (championship.championship_type !== 'team') {
                    return interaction.reply({
                        content: '⚠️ Esse campeonato não utiliza equipes.',
                        ephemeral: true,
                    });
                }

                if (championship.status !== 'active') {
                    return interaction.reply({
                        content: '⚠️ Campeonato encerrado.',
                        ephemeral: true,
                    });
                }

                const teamResult = await query(
                    `SELECT id, name
                     FROM championship_teams
                     WHERE id = $1 AND championship_id = $2`,
                    [teamId, championshipId],
                );

                if (!teamResult.rows.length) {
                    return interaction.reply({
                        content: '❌ Equipe não encontrada nesse campeonato. Confira o ID.',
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
                        content: '❌ Esse membro não está inscrito como piloto nesse campeonato.',
                        ephemeral: true,
                    });
                }

                const driver = driverResult.rows[0];
                const team = teamResult.rows[0];

                const existingTeam = await query(
                    `SELECT t.id, t.name
                     FROM championship_team_drivers td
                     INNER JOIN championship_teams t ON t.id = td.team_id
                     WHERE td.driver_id = $1`,
                    [driver.id],
                );

                if (existingTeam.rows.length) {
                    const currentTeam = existingTeam.rows[0];

                    if (Number(currentTeam.id) === Number(team.id)) {
                        return interaction.reply({
                            content: `⚠️ **${driver.display_name}** já está na equipe **${team.name}**.`,
                            ephemeral: true,
                        });
                    }

                    return interaction.reply({
                        content: `⚠️ **${driver.display_name}** já pertence à equipe **${currentTeam.name}**. Desvincule-o antes de vinculá-lo a outra equipe.`,
                        ephemeral: true,
                    });
                }

                await query(
                    `INSERT INTO championship_team_drivers (team_id, driver_id)
                     VALUES ($1, $2)`,
                    [team.id, driver.id],
                );

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('🏁 Piloto vinculado!')
                    .setDescription(`${member} foi vinculado à equipe **${team.name}**.`)
                    .addFields(
                        { name: 'Campeonato', value: championship.name, inline: true },
                        { name: 'Equipe', value: team.name, inline: true },
                    )
                    .setTimestamp();

                return interaction.reply({ embeds: [embed] });
            }

            // DESVINCULAR PILOTO DA EQUIPE
            if (group === 'equipe' && subcommand === 'desvincular') {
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
                        content: '❌ Campeonato não encontrado.',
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
                        content: '⚠️ Campeonato encerrado.',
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
                        content: '❌ Esse membro não está inscrito nesse campeonato.',
                        ephemeral: true,
                    });
                }

                const driver = driverResult.rows[0];

                const teamResult = await query(
                    `SELECT t.id, t.name
                     FROM championship_team_drivers td
                     INNER JOIN championship_teams t ON t.id = td.team_id
                     WHERE td.driver_id = $1
                       AND t.championship_id = $2`,
                    [driver.id, championshipId],
                );

                if (!teamResult.rows.length) {
                    return interaction.reply({
                        content: `⚠️ **${driver.display_name}** não está vinculado a nenhuma equipe desse campeonato.`,
                        ephemeral: true,
                    });
                }

                const team = teamResult.rows[0];

                await query(
                    `DELETE FROM championship_team_drivers
                     WHERE driver_id = $1 AND team_id = $2`,
                    [driver.id, team.id],
                );

                const embed = new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle('✅ Piloto desvinculado!')
                    .setDescription(
                        `**${driver.display_name}** foi removido da equipe **${team.name}**.`,
                    )
                    .addFields({
                        name: 'Campeonato',
                        value: championship.name,
                    })
                    .setFooter({
                        text: 'O piloto continua inscrito no campeonato.',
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
                                                           
 
