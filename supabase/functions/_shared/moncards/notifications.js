(function (root) {
  'use strict';

  // Notificações: quais avisos existem, quando saem e com que texto. Regras puras; quem envia é a
  // Edge Function (supabase/functions/game/push.ts), chamada a cada 15 minutos pelo pg_cron.

  const QUIET_START = 22; // das 22 h às 8 h (hora do jogador) nenhum aviso é enviado
  const QUIET_END = 8;
  const STREAK_HOUR = 20;
  const REMINDER_WINDOW = 2; // horas em que o lembrete ainda faz sentido depois do horário escolhido
  const BATTLE_PER_DAY = 5;
  const FRIENDS_PER_DAY = 3;
  const STUDY_HOURS = Object.freeze(Array.from({ length: 14 }, (_, index) => QUIET_END + index));
  const DEFAULTS = Object.freeze({ study: true, hour: 18, streak: true, battle: true });

  // Textos por idioma (settings.language; contas antigas: português).
  const TEXTS = {
    pt: {
      nightTitle: count => (count === 1 ? 'Novo desafio de batalha' : `${count} desafios de batalha`),
      nightBody: count => (count === 1 ? 'Um jogador desafiou você durante a noite.' : 'Você recebeu desafios durante a noite.'),
      streakTitle: count => `Sua sequência de ${count} ${count === 1 ? 'dia' : 'dias'} acaba hoje`,
      streakBody: missing => `Estude ${missing} min para não perder a sequência.`,
      study: ['Hora de estudar', 'Seus monstros estão esperando para treinar com você.'],
      incoming: (name, bet) => ['Novo desafio de batalha', `${name} desafiou você${bet ? ` (aposta de ${bet} moedas)` : ''}.`],
      result: name => ['Resultado de batalha', `${name} aceitou seu desafio. Veja o resultado na aba Batalha.`],
      'friend-request': name => ['Convite de amizade', `${name} quer ser seu amigo no MonCards.`],
      'friend-accepted': name => ['Nova amizade', `${name} e você agora são amigos.`],
      declined: (name, bet) => ['Desafio recusado', `${name} recusou seu desafio.${bet ? ' A aposta voltou para você.' : ''}`]
    },
    en: {
      nightTitle: count => (count === 1 ? 'New battle challenge' : `${count} battle challenges`),
      nightBody: count => (count === 1 ? 'A player challenged you overnight.' : 'You received challenges overnight.'),
      streakTitle: count => `Your ${count}-day streak ends today`,
      streakBody: missing => `Study ${missing} min to keep your streak.`,
      study: ['Time to study', 'Your monsters are waiting to train with you.'],
      incoming: (name, bet) => ['New battle challenge', `${name} challenged you${bet ? ` (${bet}-coin bet)` : ''}.`],
      result: name => ['Battle result', `${name} accepted your challenge. See the result in the Battle tab.`],
      'friend-request': name => ['Friend request', `${name} wants to be your friend on MonCards.`],
      'friend-accepted': name => ['New friend', `You and ${name} are now friends.`],
      declined: (name, bet) => ['Challenge declined', `${name} declined your challenge.${bet ? ' Your bet was returned.' : ''}`]
    }
  };
  const textsOf = settings => (settings?.language === 'en' ? TEXTS.en : TEXTS.pt);

  // Preferências do jogador, com o padrão no lugar do que faltar (contas antigas não têm nada).
  function settingsOf(settings) {
    const saved = settings?.notifications && typeof settings.notifications === 'object' ? settings.notifications : {};
    const flag = key => (typeof saved[key] === 'boolean' ? saved[key] : DEFAULTS[key]);
    return { study: flag('study'), hour: STUDY_HOURS.includes(saved.hour) ? saved.hour : DEFAULTS.hour, streak: flag('streak'), battle: flag('battle') };
  }

  function localHour(now, timeZone) {
    const server = root.MonCardsServer;
    return Number(new Intl.DateTimeFormat('en-GB', {
      timeZone: server.validTimeZone(timeZone) ? timeZone : 'UTC', hour: '2-digit', hourCycle: 'h23'
    }).format(new Date(now)));
  }

  const isQuiet = hour => hour >= QUIET_START || hour < QUIET_END;

  // player: { timeZone, settings, streak, daily, studying, otherApp, pending: [datas dos desafios recebidos] }
  // Devolve o aviso que deve sair agora, ou null. No máximo um por vez.
  function dueReminder(player, now) {
    const server = root.MonCardsServer;
    const hour = localHour(now, player.timeZone);
    if (isQuiet(hour)) return null;
    const day = server.localDate(now, player.timeZone);
    const settings = settingsOf(player.settings);
    const texts = textsOf(player.settings);

    // Desafios que chegaram durante a noite são avisados de uma vez, de manhã.
    if (settings.battle && hour < QUIET_END + REMINDER_WINDOW) {
      const night = (player.pending || []).filter(date => {
        const at = Date.parse(date);
        return now - at < 12 * 3600000 && isQuiet(localHour(at, player.timeZone));
      }).length;
      if (night) {
        return {
          kind: 'battle-night', day, limit: 1, tag: 'battle-night', section: 'batalha',
          title: texts.nightTitle(night), body: texts.nightBody(night)
        };
      }
    }

    const daily = player.daily && player.daily.date >= day ? player.daily : null;
    const studied = Number(daily?.generalMinutes) > 0 || Number(daily?.languageXp) > 0;
    if (player.studying) return null;

    const streak = player.streak || {};
    const count = Number(streak.count) || 0;
    const atRisk = settings.streak && count > 0 && streak.lastDate === server.previousDate(day);
    if (atRisk && hour >= STREAK_HOUR) {
      const missing = Math.max(1, root.MonCardsEconomy.economy.study.streakMinutes - (Number(daily?.generalMinutes) || 0));
      return {
        kind: 'streak', day, limit: 1, tag: 'streak', section: 'estudar',
        title: texts.streakTitle(count), body: texts.streakBody(missing)
      };
    }
    // Quem usou o MonCards2 por último recebe o lembrete de lá, e não os dois.
    if (settings.study && !player.otherApp && !studied && hour >= settings.hour && hour < settings.hour + REMINDER_WINDOW) {
      return {
        kind: 'study', day, limit: 1, tag: 'study', section: 'estudar',
        title: texts.study[0], body: texts.study[1]
      };
    }
    return null;
  }

  // Aviso imediato de um desafio ou de um convite de amizade. Devolve null se o jogador não quer ou se é noite para ele.
  function battleNotice(event, player, now) {
    if (!settingsOf(player.settings).battle || isQuiet(localHour(now, player.timeZone))) return null;
    const { kind, challenge, friend } = event;
    const texts = textsOf(player.settings);
    if (friend) {
      const [title, body] = texts[kind](friend.name);
      return { kind: 'friend', day: root.MonCardsServer.localDate(now, player.timeZone), limit: FRIENDS_PER_DAY, tag: `friend-${friend.id}`, section: 'amigos', title, body };
    }
    const other = kind === 'incoming' ? challenge.challenger_name : challenge.opponent_name;
    const text = ['incoming', 'result', 'declined'].includes(kind) ? texts[kind](other, challenge.bet) : null;
    if (!text) return null;
    return {
      kind: 'battle', day: root.MonCardsServer.localDate(now, player.timeZone), limit: BATTLE_PER_DAY,
      // O mesmo tag do aviso mostrado pelo site aberto: o segundo substitui o primeiro.
      tag: challenge.id, section: 'batalha', title: text[0], body: text[1]
    };
  }

  // Só serviços de notificação conhecidos: o endereço vem do navegador, e o servidor faz um pedido a ele.
  const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)+push\.apple\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)+notify\.windows\.com$/];
  function validSubscription(value) {
    const { endpoint, p256dh, auth } = value || {};
    if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
    let url;
    try { url = new URL(endpoint); } catch { return false; }
    if (url.protocol !== 'https:' || url.port || url.username || url.password || !PUSH_HOSTS.some(host => host.test(url.hostname))) return false;
    return typeof p256dh === 'string' && /^[A-Za-z0-9_-]{87}$/.test(p256dh) && typeof auth === 'string' && /^[A-Za-z0-9_-]{22}$/.test(auth);
  }

  const api = { DEFAULTS, STUDY_HOURS, settingsOf, dueReminder, battleNotice, validSubscription };
  root.MonCardsNotifications = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
