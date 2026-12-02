export const MANAGER_ROLE = '🎪 Diretor de Eventos';

export function isManager(member) {
    return member?.roles?.cache?.some(
        role => role.name === MANAGER_ROLE
    ) ?? false;
}

export async function requireManager(interaction) {
    if (isManager(interaction.member)) {
        return true;
    }

    await interaction.reply({
        content: '❌ Você precisa do cargo 🎪 Diretor de Eventos para realizar esta ação.',
        ephemeral: true
    });

    return false;
}

export function parseScheduledDate(value) {
    if (!value) return null;

    const match = value.match(
        /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/
    );

    if (!match) return null;

    const [, day, month, year, hour, minute] = match;

    const date = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute)
    );

    if (
        date.getFullYear() !== Number(year) ||
        date.getMonth() !== Number(month) - 1 ||
        date.getDate() !== Number(day) ||
        date.getHours() !== Number(hour) ||
        date.getMinutes() !== Number(minute)
    ) {
        return null;
    }

    return date;
}

export async function getChampionship(championshipId, guildId, pool) {
    const result = await pool.query(
        `SELECT *
         FROM championships
         WHERE id = $1 AND guild_id = $2`,
        [championshipId, guildId]
    );

    return result.rows[0] ?? null;
}

export async function deleteDiscordEvent(guild, eventId) {
    if (!eventId) return true;

    try {
        const event = await guild.scheduledEvents.fetch(eventId);

        if (event) {
            await event.delete();
        }

        return true;
    } catch (error) {
        if (error.code === 10070) {
            return true;
        }

        console.error(
            '[PITLANE F1] Erro ao excluir evento do Discord:',
            error
        );

        return false;
    }
}
