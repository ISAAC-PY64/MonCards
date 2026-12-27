// Envio das notificações (Web Push). As regras (o que avisar e quando) estão em
// shared/notifications.js e a criptografia em shared/web-push.js.

// deno-lint-ignore no-explicit-any
type Any = any;
type Subscription = { endpoint: string; p256dh: string; auth: string };
type Notice = { kind: string; day: string; limit: number; tag: string; section: string; title: string; body: string; app?: number };
type PushConfig = { publicKey: string; privateJwk: JsonWebKey; cronSecret: string; url: string };
type PlayerRow = { user_id: string; player: Any; subscriptions: Subscription[] | null };

const PAGE = 200;
const PARALLEL = 20;

// rules e playersRpc: o MonCards2 usa este mesmo envio com os avisos dele (MC2Notices) e mc2_push_players.
export function createPush({ admin, check, functionUrl, subject, rules, playersRpc = 'push_players' }: {
  admin: Any;
  check: (result: Any) => Any;
  functionUrl: string;
  subject: string;
  rules?: Any;
  playersRpc?: string;
}) {
  const Rules = rules || (globalThis as Any).MonCardsNotifications;
  const WebPush = (globalThis as Any).MonCardsWebPush;
  let cached: PushConfig | null = null;

  async function read(): Promise<PushConfig | null> {
    const row = check(await admin.from('server_config').select('value').eq('key', 'push').maybeSingle());
    return row?.value ?? null;
  }

  // As chaves são criadas uma única vez, no primeiro jogador que ativa as notificações. Se duas
  // chamadas criarem ao mesmo tempo, vale a que foi gravada primeiro.
  async function config(create: boolean): Promise<PushConfig | null> {
    cached ??= await read();
    if (cached || !create) return cached;
    const keys = await WebPush.generateVapidKeys();
    const secret = WebPush.toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    check(await admin.from('server_config').upsert(
      { key: 'push', value: { ...keys, cronSecret: secret, url: functionUrl } },
      { onConflict: 'key', ignoreDuplicates: true }
    ));
    cached = await read();
    if (!cached) throw new Error('A configuração das notificações não foi gravada.');
    return cached;
  }

  async function deliver(row: PlayerRow, notice: Notice, now: number) {
    const keys = await config(false);
    if (!keys || !row.subscriptions?.length) return;
    // Reserva antes de enviar: um aviso repetido é pior que um aviso perdido.
    const claimed = check(await admin.rpc('claim_push', { p_user_id: row.user_id, p_day: notice.day, p_kind: notice.kind, p_limit: notice.limit }));
    if (!claimed) return;
    const payload = { title: notice.title, body: notice.body, tag: notice.tag, section: notice.section, app: notice.app };
    await Promise.all(row.subscriptions.map(async subscription => {
      try {
        const request = await WebPush.buildRequest(subscription, payload, keys, { subject, now });
        const response = await fetch(subscription.endpoint, { ...request, redirect: 'error', signal: AbortSignal.timeout(10000) });
        await response.body?.cancel();
        // O aparelho cancelou a inscrição (desinstalou o app, bloqueou os avisos): esquece o endereço.
        if (response.status === 404 || response.status === 410) {
          check(await admin.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint));
        } else if (!response.ok) {
          console.warn('push: recusado', new URL(subscription.endpoint).hostname, response.status);
        }
      } catch (error) {
        console.warn('push: falha no envio', error instanceof Error ? error.message : error);
      }
    }));
  }

  async function sendBattleNotice(event: Any, now: number) {
    const rows: PlayerRow[] = check(await admin.rpc(playersRpc, { p_user_id: event.userId }));
    const row = rows?.[0];
    const notice = row && Rules.battleNotice(event, row.player, now);
    if (row && notice) await deliver(row, notice, now);
  }

  async function sendReminders(now: number) {
    let after: string | null = null;
    for (;;) {
      const rows: PlayerRow[] = check(await admin.rpc(playersRpc, { p_after: after, p_limit: PAGE })) || [];
      for (let start = 0; start < rows.length; start += PARALLEL) {
        await Promise.all(rows.slice(start, start + PARALLEL).map(async row => {
          try {
            const notice = Rules.dueReminder(row.player, now);
            if (notice) await deliver(row, notice, now);
          } catch (error) {
            console.error('push: lembrete de um jogador', error);
          }
        }));
      }
      if (rows.length < PAGE) return;
      after = rows[rows.length - 1].user_id;
    }
  }

  return { config, sendBattleNotice, sendReminders };
}
