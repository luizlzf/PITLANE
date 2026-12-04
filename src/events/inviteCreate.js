
import { query } from '../database/database.js';
import { updateInviteCache } from '../services/inviteTracker.js';

const INVITE_ROLE_ID = '1578162356914094151';

export default {
    name: 'inviteCreate',

    async execute(invite) {
        try {
            const guild = invite.guild;
            const inviter = invite.inviter;

            if (!guild) return;

            // Atualiza o cache com todos os convites do servidor.
            const invites = await guild.invites.fetch();
            updateInviteCache(guild.id, invites);

            if (!inviter) return;

            const member = await guild.members
                .fetch(inviter.id)
                .catch(() => null);

            if (!member?.roles.cache.has(INVITE_ROLE_ID)) return;

            await query(`
                INSERT INTO invite_tracker (guild_id, invite_code, inviter_id)
                VALUES ($1, $2, $3)
                ON CONFLICT (guild_id, invite_code)
                DO UPDATE SET inviter_id = EXCLUDED.inviter_id;
            `, [guild.id, invite.code, inviter.id]);

            console.log(
                `[PITLANE F1] Convite ${invite.code} registrado para ${inviter.tag}.`
            );
        } catch (error) {
            console.error(
                '[PITLANE F1] Erro ao registrar convite:',
                error
            );
        }
    },
};
