// Notificações do MonCards2: quais existem, quando saem e com que texto. Regras puras; quem envia é a Edge
// Function "moncards2", com o mesmo envio do MonCards (supabase/functions/game/push.ts) e os mesmos aparelhos.
(function (root) {
  'use strict';

  const N = root.MC2Numbers || require('./numbers.js');
  const G = root.MC2Game || require('./game.js');

  const QUIET_START = 22; // das 22 h às 8 h (hora do jogador) nada é enviado, como no MonCards
  const QUIET_END = 8;
  const STREAK_HOUR = 20;
  const REMINDER_WINDOW = 2;
  const FOCUS_WINDOW = 2 * 3600000; // depois disso, avisar que o foco acabou não ajuda mais
  const STUDY_HOURS = Object.freeze(Array.from({ length: 14 }, (_, index) => QUIET_END + index));
  const DEFAULTS = Object.freeze({ focus: true, study: true, hour: 18, streak: true, friends: true });

  const TEXTS = {
    pt: {
      focus: ['Foco concluído!', 'Volte para receber a energia e o XP dos seus monstros.'],
      study: ['Hora de focar', 'Seus monstros estão prontos para treinar com você.'],
      streak: (count, missing) => [`Sua sequência de ${count} ${count === 1 ? 'dia' : 'dias'} acaba hoje`, `Foque ${missing} min no MonCards para não perder a sequência.`],
      evening: missing => ['Hora de focar', `Foque ${missing} min no MonCards para o dia de hoje contar na sua sequência.`],
      live: name => ['Convite para duelo', `${name} chamou você para lutar agora.`],
      message: name => ['Mensagem nova', `${name} mandou uma mensagem no MonCards.`],
      cheer: (name, cheer) => [`${name} torceu por você`, cheer.text],
      duo: name => ['Sequência em dupla', `${name} quer fazer uma sequência com você.`],
      duoOn: name => ['Sequência em dupla', `${name} aceitou. Os dias de foco dos dois já contam.`]
    },
    en: {
      focus: ['Focus complete!', 'Come back to collect the energy and your monsters’ XP.'],
      study: ['Time to focus', 'Your monsters are ready to train with you.'],
      streak: (count, missing) => [`Your ${count}-day streak ends today`, `Focus ${missing} min on MonCards to keep your streak.`],
      evening: missing => ['Time to focus', `Focus ${missing} min on MonCards so today counts toward your streak.`],
      live: name => ['Duel invite', `${name} wants to fight you right now.`],
      message: name => ['New message', `${name} sent you a message on MonCards.`],
      cheer: (name, cheer) => [`${name} cheered for you`, cheer.en],
      duo: name => ['Streak together', `${name} wants to start a streak with you.`],
      duoOn: name => ['Streak together', `${name} accepted. Focus days now count for both of you.`]
    }
  };
  const textsOf = settings => (settings?.language === 'en' ? TEXTS.en : TEXTS.pt);

  function settingsOf(settings) {
    const saved = settings?.notifications || {};
    const flag = key => (typeof saved[key] === 'boolean' ? saved[key] : DEFAULTS[key]);
    return { focus: flag('focus'), study: flag('study'), hour: STUDY_HOURS.includes(saved.hour) ? saved.hour : DEFAULTS.hour, streak: flag('streak'), friends: flag('friends') };
  }

  const localHour = (now, timeZone) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: timeZone || 'UTC', hour: '2-digit', hourCycle: 'h23' }).format(new Date(now)));
  const isQuiet = (now, timeZone) => { const hour = localHour(now, timeZone); return hour >= QUIET_START || hour < QUIET_END; };
  const notice = (day, kind, limit, section, [title, body], tag = kind) => ({ app: 2, kind, day, limit, tag, section, title, body });

  // player: { timeZone, settings, started, streak, freezes, day, focus }
  function dueReminder(player, now) {
    if (!player.started || isQuiet(now, player.timeZone)) return null;
    const { today, yesterday } = G.daysIn(now, player.timeZone);
    const settings = settingsOf(player.settings);
    const texts = textsOf(player.settings);

    if (player.focus) {
      // Com o app aberto, o foco é encerrado sozinho em instantes: os 5 segundos evitam um aviso à toa.
      const late = now - (player.focus.startedAt + player.focus.minutes * 60000);
      return settings.focus && late >= 5000 && late < FOCUS_WINDOW ? notice(today, `mc2-focus-${player.focus.startedAt}`, 1, 'focar', texts.focus, 'mc2-focus') : null;
    }
    const hour = localHour(now, player.timeZone);
    const minutes = player.day?.date === today ? player.day.minutes : 0;
    // Com um Protetor já cobrindo os dias parados, a sequência também está valendo.
    const { streak } = G.coveredStreak(player, yesterday);
    const count = streak?.count || 0;
    // Quem ainda tem Protetor para amanhã não perde a sequência hoje: o aviso só chama para focar, sem dizer que ela acaba.
    const spare = (player.freezes || 0) - G.coveredStreak(player, yesterday).used;
    if (settings.streak && count > 0 && streak.lastDate === yesterday && hour >= STREAK_HOUR) {
      const missing = Math.max(1, N.focus.streakMinutes - minutes);
      return notice(today, 'mc2-streak', 1, 'focar', spare < 1 ? texts.streak(count, missing) : texts.evening(missing));
    }
    if (settings.study && !minutes && hour >= settings.hour && hour < settings.hour + REMINDER_WINDOW) return notice(today, 'study', 1, 'focar', texts.study);
    return null;
  }

  // event: { kind: 'message' | 'cheer' | 'duo' | 'duo-on' | 'live', friend: { id, name }, cheer? }. O texto da mensagem nunca vai no aviso.
  function battleNotice(event, player, now) {
    if (!settingsOf(player.settings).friends || isQuiet(now, player.timeZone)) return null;
    const { today } = G.daysIn(now, player.timeZone);
    const texts = textsOf(player.settings);
    if (event.kind === 'message') return notice(today, 'mc2-message', 10, 'amigos', texts.message(event.friend.name), `mc2-message-${event.friend.id}`);
    if (event.kind === 'live') return notice(today, 'mc2-live', 10, 'amigos', texts.live(event.friend.name), `mc2-live-${event.friend.id}`);
    if (event.kind === 'duo' || event.kind === 'duo-on') return notice(today, 'mc2-duo', 3, 'amigos', texts[event.kind === 'duo' ? 'duo' : 'duoOn'](event.friend.name), `mc2-duo-${event.friend.id}`);
    return notice(today, 'mc2-cheer', 3, 'amigos', texts.cheer(event.friend.name, N.cheers.find(item => item.id === event.cheer)), `mc2-cheer-${event.friend.id}`);
  }

  const api = { DEFAULTS, STUDY_HOURS, settingsOf, dueReminder, battleNotice };
  root.MC2Notices = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
