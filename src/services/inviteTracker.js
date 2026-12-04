import { query } from '../database/database.js';

const INVITE_ROLE_ID = '1578162356914094151';
const V1_ROLE_ID = '1577750435027226755';

const invitesCache = new Map();

export async function loadGuildInvites(client) {
    for (const guild of client.guilds.cache.values()) {
        try {
            const invites = await guild.invites.fetch();

            invitesCache.set(
                guild.id,
                new Map(invites.map((invite) => [
                    invite.code,
                    {
                        uses: invite.uses ?? 0,
                        inviterId: invite.inviter?.id ?? null,
                    },
                ]))
            );

            for (const invite of invites.values()) {
                if (!invite.inviter) continue;

                const inviter = await guild.members
                    .fetch(invite.inviter.id)
                    .catch(() => null);

                if (!inviter?.roles.cache.has(INVITE_ROLE_ID)) continue;

                await query(`
                    INSERT INTO invite_tracker (guild_id, invite_code, inviter_id)
                    VALUES ($1, $2, $3)
                    ON CONFLICT (guild_id, invite_code)
                    DO UPDATE SET inviter_id = EXCLUDED.inviter_id;
                `, [guild.id, invite.code, invite.inviter.id]);
            }
        } catch (error) {
            console.error(
                `[PITLANE F1] Erro ao carregar convites de ${guild.name}:`,
                error
            );
        }
    }
}

export async function handleMemberJoin(member) {
    try {
        const guild = member.guild;
        const previousInvites = invitesCache.get(guild.id) ?? new Map();

        const currentInvites = await guild.invites.fetch();

        const usedInvite = currentInvites.find((invite) => {
            const previous = previousInvites.get(invite.code);
            return previous && (invite.uses ?? 0) > previous.uses;
        });

        invitesCache.set(
            guild.id,
            new Map(currentInvites.map((invite) => [
                invite.code,
                {
                    uses: invite.uses ?? 0,
                    inviterId: invite.inviter?.id ?? null,
                },
            ]))
        );

        if (!usedInvite) return;

        const result = await query(`
            SELECT inviter_id
            FROM invite_tracker
            WHERE guild_id = $1 AND invite_code = $2
            LIMIT 1;
        `, [guild.id, usedInvite.code]);

        if (result.rows.length === 0) return;

        const inviterId = result.rows[0].inviter_id;

        const inviter = await guild.members
            .fetch(inviterId)
            .catch(() => null);

        if (!inviter?.roles.cache.has(INVITE_ROLE_ID)) return;

        const v1Role = guild.roles.cache.get(V1_ROLE_ID);

        if (!v1Role) {
            console.error('[PITLANE F1] Cargo V1 não encontrado.');
            return;
        }

        await member.roles.add(v1Role);

        const welcomeChannel = guild.systemChannel;

        if (welcomeChannel) {
            await welcomeChannel.send({
                content: `🏁 Seja bem-vindo(a), ${member}! Você entrou pelo convite de ${inviter}.`,
                allowedMentions: {
                    users: [member.id, inviter.id],
                },
            });
        }

        console.log(
            `[PITLANE F1] ${member.user.tag} entrou pelo convite de ${inviter.user.tag}.`
        );
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro ao processar entrada por convite:',
            error
        );
    }
}

export function updateInviteCache(guildId, invites) {
    invitesCache.set(
        guildId,
        new Map(invites.map((invite) => [
            invite.code,
            {
                uses: invite.uses ?? 0,
                inviterId: invite.inviter?.id ?? null,
            },
        ]))
    );
}
