import {
    GuildScheduledEventEntityType,
    GuildScheduledEventPrivacyLevel,
} from 'discord.js';

import { getSeasonCalendar } from './f1Api.js';

export async function syncRaceEvents(guild) {
    const season = new Date().getFullYear();
    const races = await getSeasonCalendar(season);

    const botMember = await guild.members.fetchMe();

    if (!botMember.permissions.has('ManageEvents')) {
        throw new Error(
            'O bot precisa da permissão Gerenciar Eventos.',
        );
    }

    const existingEvents = await guild.scheduledEvents.fetch();

    const upcomingRaces = races.filter((race) => {
        return race.raceDateISO &&
            new Date(race.raceDateISO).getTime() > Date.now();
    });

    let created = 0;
    let updated = 0;

    for (const race of upcomingRaces) {
        const startDate = new Date(race.raceDateISO);
        const endDate = new Date(
            startDate.getTime() + 3 * 60 * 60 * 1000,
        );

        const eventName = `🏁 GP ${race.name} — ${season}`;

        const description = [
            `Grande Prêmio: ${race.name}`,
            `Circuito: ${race.circuit}`,
            `Local: ${race.locality}, ${race.country}`,
            `Data: ${race.raceDate}`,
            '',
            'Evento oficial do PITLANE F1.',
        ].join('\n');

        const existing = existingEvents.find(
            (event) => event.name === eventName,
        );

        const eventData = {
            name: eventName,
            description,
            scheduledStartTime: startDate,
            scheduledEndTime: endDate,
            privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
            entityType: GuildScheduledEventEntityType.External,
            entityMetadata: {
                location: `${race.circuit}, ${race.locality}, ${race.country}`,
            },
        };

        if (existing) {
            await existing.edit(eventData);
            updated++;
        } else {
            await guild.scheduledEvents.create(eventData);
            created++;
        }
    }

    return {
        total: upcomingRaces.length,
        created,
        updated,
    };
}
