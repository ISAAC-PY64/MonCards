'use strict';

// Bolinha de online dos amigos. A pessoa está online com o jogo aberto, à vista e em uso: a página manda um sinal a cada
// N.presence.beatSeconds. Aba escondida, tela apagada ou N.presence.idleMinutes sem nenhum toque: ela avisa que saiu.
// Durante um foco com a tela à vista ninguém toca no aparelho (é a hora de estudar), e isso conta como uso.
// Se a página fechar sem conseguir avisar, o servidor deixa de contar depois de N.presence.onlineSeconds.
const Presence = {
  tab: crypto.randomUUID(), touched: Date.now(), sent: false, at: 0, busy: false,
  // Só o que a pessoa faz: o navegador repete a posição do mouse quando a tela muda sozinha.
  touch(event) {
    if (event?.type === 'pointermove') { const spot = `${event.screenX},${event.screenY}`; if (spot === Presence.spot) return; Presence.spot = spot; }
    Presence.touched = Date.now();
    if (!Presence.sent) Presence.sync();
  },
  here() {
    if (!App.state || document.hidden) return false;
    if (App.state.focus) Presence.touched = Date.now();
    return Date.now() - Presence.touched < N.presence.idleMinutes * 60000;
  },
  async sync() {
    if (Presence.busy || !App.state || !navigator.onLine) return;
    const on = Presence.here();
    if (on ? Presence.sent && Date.now() - Presence.at < N.presence.beatSeconds * 1000 : !Presence.sent) return;
    Presence.busy = true;
    Presence.at = Date.now();
    Presence.sent = on;
    // Sem resposta, o próximo sinal tenta de novo. Isto nunca incomoda quem joga.
    try { Presence.show((await Net.act('presence', { on, tab: Presence.tab })).online); } catch { /* sem conexão */ }
    Presence.busy = false;
    // Saiu ou voltou enquanto o pedido estava no ar.
    if (Presence.here() !== Presence.sent) Presence.sync();
  },
  // Acende e apaga as bolinhas sem refazer a tela.
  show(online) {
    if (!App.social || !Array.isArray(online)) return;
    const rows = [...document.querySelectorAll('.friend-row.has-chat .friend-open')];
    for (const person of App.social.friends) {
      person.online = online.includes(person.userId);
      const row = rows.find(item => item.dataset.person === person.username);
      row?.querySelector('.avatar').classList.toggle('is-online', person.online);
      const label = row?.querySelector('.online-label');
      if (label) label.hidden = !person.online;
    }
  }
};
for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(type, Presence.touch, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) Presence.touched = Date.now(); Presence.sync(); });
setInterval(Presence.sync, 5000);
