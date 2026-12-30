'use strict';

// Duelo entre amigos (mundo/duelo.html): três modos, em que a equipe inteira luta ao mesmo tempo e a pessoa comanda.
// Ao vivo: um convida, o outro aceita (ações live.* do servidor) e os dois aparelhos conversam por um canal do Supabase
// Realtime com nome sorteado, que só eles conhecem. Quem convidou faz as contas da luta. Sem esperar: a equipe do amigo é
// comandada pelo jogo e a luta não conta no placar.

const DUEL_MODES = {
  equipe: { name: 'Equipe inteira', text: 'Todos lutam ao mesmo tempo. Vence quem derrubar a outra equipe.' },
  cristais: { name: 'Cristais', text: 'Segure os cristais do campo. Quem fizer 100 pontos primeiro vence.' },
  cadeia: { name: 'Reação em cadeia', text: 'Solte os poderes em sequência para um golpe com a equipe toda.' }
};
const DUEL_KEY = 'moncards2-duelo';
const Duel = { box: null, api: null, fight: null, line: null, timer: 0, checking: false, checked: 0, answered: new Set() };
const duelMode = () => (Object.hasOwn(DUEL_MODES, stored(DUEL_KEY)) ? stored(DUEL_KEY) : 'equipe');

// ---------- janelas ----------

function duelSheet({ name }) {
  const person = personOf(name);
  const mode = duelMode();
  return `${closeButton}<header class="sheet-head"><h2>Duelo</h2></header>${faceOffHtml(person)}
    <div class="duel-modes" role="group" aria-label="Modo">${Object.entries(DUEL_MODES).map(([id, item]) => `<button type="button" data-act="duel-mode" data-mode="${id}" aria-pressed="${id === mode}">${item.name}</button>`).join('')}</div>
    <p class="duel-text">${DUEL_MODES[mode].text}</p>
    <div class="duel-team">${G.activeMonsters(App.state).map(monster => `<img src="${esc(art(monster.id, monster.variant))}" alt="${esc(def(monster.id).name)}">`).join('')}<button class="btn alt" type="button" data-act="go-team">Trocar equipe</button></div>
    <p class="muted">Grátis e sem prêmio. Cada espécie tem status próprios no duelo: nível e cartas não contam.</p>
    <p class="muted">Sem esperar, o jogo comanda a equipe de ${nameHtml(person)}, e a luta não conta no placar.</p>
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="duel-invite" data-name="${esc(name)}">Convidar para lutar agora</button><button class="btn alt" type="button" data-act="duel-solo" data-name="${esc(name)}">Lutar sem esperar</button></div>`;
}
const waitSheet = ({ name, mode }) => `<header class="sheet-head"><h2>${DUEL_MODES[mode].name}</h2></header>${faceOffHtml(personOf(name))}
    <p role="status">Esperando ${nameHtml(personOf(name))} aceitar…</p>${personOf(name).online ? '' : `<p class="muted">${nameHtml(personOf(name))} não está com o jogo aberto agora. O convite vale por 3 minutos.</p>`}
    <div class="sheet-foot"><button class="btn alt big" type="button" data-act="duel-cancel">Cancelar</button></div>`;
const challengeSheet = ({ name, displayName, mode }) => `<header class="sheet-head"><h2>Duelo</h2></header>${personOf(name) ? faceOffHtml(personOf(name)) : ''}
    <p><b class="name" translate="no">${esc(displayName)}</b> <span>chamou você para lutar agora.</span></p><h3>${DUEL_MODES[mode].name}</h3><p>${DUEL_MODES[mode].text}</p>
    <div class="sheet-foot"><button class="btn gold big" type="button" data-act="duel-yes">Aceitar e lutar</button><button class="btn alt" type="button" data-act="duel-no">Agora não</button></div>`;

// ---------- convites ----------

// Pergunta ao servidor se alguém chamou. Só com o jogo em uso e fora de um foco; esperando resposta, mais vezes.
const duelFree = () => Boolean(App.state?.demoDone && !App.state.focus && !App.state.fight && !App.scene && !Battle.stage && !App.busy && !App.pending.length && !touring());
async function checkDuels() {
  const waiting = App.sheet?.kind === 'espera' ? App.sheet : null;
  if (Duel.checking || Duel.box || !App.state || !App.social?.friends.length || !navigator.onLine || (!waiting && (!duelFree() || !Presence.here()))) return;
  if (Date.now() - Duel.checked < (waiting ? 2500 : 12000)) return;
  Duel.checking = true;
  Duel.checked = Date.now();
  try {
    const { live } = await Net.act('live.check', {});
    if (waiting && App.sheet === waiting) {
      if (!live.mine || live.mine.id !== waiting.id) { closeSheet(); toast('O convite não foi aceito.'); }
      else if (live.mine.fight) openDuel(live.mine.fight);
    } else if (!waiting) {
      const invite = live.invites.find(item => !Duel.answered.has(item.id) && Object.hasOwn(DUEL_MODES, item.mode));
      if (invite && duelFree() && !App.sheet) { Som.play('level'); openSheet('desafio', { id: invite.id, mode: invite.mode, name: invite.friend.username, displayName: invite.friend.displayName }); }
      else if (App.sheet?.kind === 'desafio' && !live.invites.some(item => item.id === App.sheet.id)) { closeSheet(); toast('Este convite não vale mais.'); }
    }
  } catch { /* sem conexão: tenta de novo na próxima vez */ }
  Duel.checking = false;
}
setInterval(checkDuels, 500);

async function duelAct(action, payload) {
  const answer = await ask(() => Net.act(action, payload));
  return answer?.result || null;
}
const duelHandlers = {
  'open-duel'(data) { openSheet('duelo', { name: data.name }); },
  'duel-mode'(data) { store(DUEL_KEY, data.mode); drawSheet(); },
  async 'duel-invite'(data) {
    if (!has3d()) return noDuel();
    const mode = duelMode();
    const result = await duelAct('live.invite', { username: data.name, mode });
    if (result) { Duel.checked = Date.now(); openSheet('espera', { name: data.name, mode, id: result.id }); }
  },
  async 'duel-solo'(data) {
    if (!has3d()) return noDuel();
    const result = await duelAct('live.solo', { username: data.name, mode: duelMode() });
    if (result) openDuel(result.fight);
  },
  'duel-cancel'() { const { id } = App.sheet; closeSheet(); Net.act('live.cancel', { id }).catch(() => {}); },
  async 'duel-yes'() {
    const { id } = App.sheet;
    if (!has3d()) return noDuel();
    Duel.answered.add(id);
    const result = await duelAct('live.answer', { id, accept: true });
    if (result) openDuel(result.fight); else closeSheet();
  },
  'duel-no'() { const { id } = App.sheet; Duel.answered.add(id); closeSheet(); Net.act('live.answer', { id, accept: false }).catch(() => {}); }
};
const noDuel = () => toast('Este aparelho não conseguiu abrir a arena em 3D.');

// ---------- a luta ----------

function openDuel(fight) {
  if (Duel.box) return;
  // Um mundo 3D por vez: a memória do iPhone não aguenta dois.
  endWorld();
  endGrove();
  endCamp();
  Crossing.photos = {};
  App.scene = 'duelo';
  App.pending = [];
  if (App.sheet) closeSheet();
  Duel.fight = fight;
  const mode = graphicsChoice() === 'auto' ? stored(`${GRAPHICS_KEY}-auto`) : graphicsChoice();
  const box = Duel.box = Object.assign(document.createElement('dialog'), { className: 'scene-box duel-box' });
  box.setAttribute('aria-label', 'Duelo');
  const frame = Object.assign(document.createElement('iframe'), { title: 'Duelo', src: `../MonCards2/mundo/duelo.html?v=${JOURNEY_VERSION}${mode ? `&g=${mode}` : ''}` });
  frame.addEventListener('load', () => { try { for (const type of ['pointerdown', 'pointermove', 'keydown']) frame.contentWindow.addEventListener(type, event => Presence.touch(event), true); } catch { /* só o resto da página conta */ } });
  box.append(frame);
  // Quem fecha é a própria luta, que pergunta antes.
  box.addEventListener('cancel', event => event.preventDefault());
  document.body.append(box);
  box.showModal();
  Duel.timer = setTimeout(() => window.MC2Duelo.falhou(frame.contentWindow), 60000);
  // O canal abre junto com a arena: quem chega primeiro já avisa que está lá.
  if (fight.id && Net.mode !== 'local') Duel.line = duelLine(fight.id, message => Duel.api?.recebe(message));
}
function endDuel() {
  clearTimeout(Duel.timer);
  Duel.line?.close();
  Duel.box?.remove();
  Object.assign(Duel, { box: null, api: null, fight: null, line: null });
  App.scene = null;
  painted = '';
  render();
}

// O canal entre os dois aparelhos. Nada do que passa por ele é gravado nem muda o progresso de ninguém.
function duelLine(id, receive) {
  const client = supabase.createClient(MONCARDS_CONFIG.supabaseUrl, MONCARDS_CONFIG.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'moncards2-duelo-canal' }, realtime: { params: { eventsPerSecond: 30 } } });
  let channel = null;
  let closed = false;
  let retry = 0;
  const open = () => {
    if (closed) return;
    const mine = channel = client.channel(`duelo:${id}`, { config: { broadcast: { self: false, ack: false } } });
    mine.on('broadcast', { event: 'm' }, message => { if (!closed) receive(message.payload); });
    mine.subscribe(status => { if (closed || mine !== channel || !['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) return; channel = null; client.removeChannel(mine); clearTimeout(retry); retry = setTimeout(open, 1500); });
  };
  open();
  return {
    // Sem conexão, o que não saiu é descartado: a próxima foto da luta traz tudo de novo.
    send(message) { if (channel?.state === 'joined') channel.send({ type: 'broadcast', event: 'm', payload: message }); },
    close() { closed = true; clearTimeout(retry); setTimeout(() => { client.removeAllChannels(); client.realtime.disconnect(); }, 400); }
  };
}

const duelOf = window => Boolean(Duel.box) && window === Duel.box.querySelector('iframe').contentWindow;
window.MC2Duelo = {
  pronto(api, from) {
    if (!duelOf(from)) return;
    clearTimeout(Duel.timer);
    Duel.api = api;
    const { fight } = Duel;
    const beast = id => ({ ...def(id), arte: beastOf(id).arte });
    api.abrir({ modo: fight.mode, vivo: Boolean(Duel.line), convidado: !fight.host, nomes: [MonCardsI18n.tr('Você'), fight.friend.displayName], times: fight.teams.map(team => team.filter(def).map(beast)), elementos: C.elements });
    Duel.box.querySelector('iframe').focus();
  },
  enviar(from, message) { if (duelOf(from)) Duel.line?.send(message); },
  // Cada um conta o que viu; o placar só muda quando os dois contam a mesma coisa.
  acabou(from, { venceu, rodada }) {
    if (!duelOf(from) || !Duel.fight.id) return;
    const { id } = Duel.fight;
    const tell = tries => Net.act('live.end', { id, round: rodada, won: venceu }).then(() => setTimeout(refreshSocial, 3000)).catch(() => { if (tries) setTimeout(tell, 3000, tries - 1); });
    tell(3);
  },
  saiu(from) { if (duelOf(from)) endDuel(); },
  falhou(from) { if (duelOf(from)) { Duel.line?.send({ x: 1 }); endDuel(); noDuel(); } }
};
