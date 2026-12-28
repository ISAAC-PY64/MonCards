'use strict';

// O foco em 3D: a clareira do Santuário (mundo/treino.html), atrás da tela de foco, com quem está treinando batendo no boneco.
// Só mostra: o tempo, a cura e o XP continuam vindo do relógio e do servidor. Quem descansa segue na carta de recuperação.
// Sem o 3D (aparelho sem WebGL, erro, demora), vale a cena desenhada de antes.

const Camp = { api: null, frame: null, timer: 0, running: false, sent: '', size: '', off: false, lost: 0, seen: false };
const campOn = () => !Camp.off && has3d();
const focusNow = () => Boolean(App.state?.focus || App.state?.demoStartedAt);
// Quem treina neste momento: a equipe, menos quem ainda está descansando.
function trainingNow() {
  const rest = App.state.focus?.rest || [];
  const tired = App.state.focus ? G.restPlan(App.state.monsters.filter(monster => rest.includes(monster.instanceId)), focusClock().elapsed / 60).filter(entry => entry.life < 1).map(entry => entry.instanceId) : [];
  return G.activeMonsters(App.state).filter(monster => !tired.includes(monster.instanceId));
}

window.MC2Treino = {
  pronto(api) { Object.assign(Camp, { api, sent: '', size: '' }); syncCamp(); },
  visto() { clearTimeout(Camp.timer); Camp.seen = true; syncCamp(); },
  falhou() { endCamp(); Camp.off = true; document.querySelector('.focus')?.classList.remove('is-3d'); },
  // Perdeu o vídeo: abre de novo e, na segunda vez, fica com a cena desenhada.
  perdido() { endCamp(); if (++Camp.lost > 1) window.MC2Treino.falhou(); else setTimeout(syncCamp, 600); }
};
function endCamp() {
  clearTimeout(Camp.timer);
  Camp.frame?.remove();
  Object.assign(Camp, { frame: null, api: null, running: false, sent: '', size: '', seen: false });
  document.body.classList.remove('camp-3d');
}
// A cena abre já na tela do primeiro monstro, para a demonstração de 10 segundos não acabar antes dela.
function syncCamp() {
  const state = App.state;
  const soon = Boolean(state?.starter && !state.demoDone);
  if (!state || !campOn() || App.scene || (!focusNow() && !soon)) { if (Camp.frame) endCamp(); return; }
  const team = trainingNow();
  if (!Camp.frame) {
    if (!team.length) return;
    // Um mundo em 3D por vez: a memória do iPhone não aguenta dois.
    if (Jornada.frame) endWorld();
    if (Grove.frame) endGrove();
    Camp.frame = worldFrame('treino3d', 'Treino', 'treino.html');
    Camp.timer = setTimeout(() => window.MC2Treino.falhou(), 30000);
    return;
  }
  if (!Camp.api) return;
  measureCamp();
  if (team.length) {
    const list = team.map(monster => { const { id, ...look } = beastOf(monster.id, monster.variant); return { ...look, id: monster.instanceId, especie: id, elemento: def(id).element }; });
    const text = JSON.stringify(list);
    if (text !== Camp.sent) { Camp.sent = text; Camp.api.definir(list); }
  }
  document.body.classList.toggle('camp-3d', focusNow() && Camp.seen && team.length > 0);
  pulseCamp();
}
// A cena ocupa o espaço entre os textos e o botão; o resto da paisagem aparece atrás deles.
function measureCamp() {
  const camp = $('#camp');
  const box = focusNow() && camp && !camp.hidden ? camp.getBoundingClientRect() : null;
  if (box && box.height < 40) return;
  const size = box ? [box.left, box.top, box.width, box.height].map(Math.round) : [0, innerHeight * .5, innerWidth, innerHeight * .35].map(Math.round);
  if (String(size) === Camp.size) return;
  Camp.size = String(size);
  Camp.api.espaco(...size);
  const focus = document.querySelector('.focus');
  if (!focus || !box) return;
  focus.style.setProperty('--camp-top', `${size[1] + scrollY}px`);
  focus.style.setProperty('--camp-end', `${size[1] + size[3] + scrollY}px`);
}
function pulseCamp() {
  if (!Camp.api) return;
  const seen = document.body.classList.contains('camp-3d') && !App.sheet && !document.hidden;
  if (seen === Camp.running) return;
  Camp.running = seen;
  if (seen) Camp.api.ligar(); else Camp.api.desligar();
}
setInterval(pulseCamp, 300);
for (const type of ['resize', 'scroll']) addEventListener(type, () => requestAnimationFrame(() => { if (Camp.api) measureCamp(); }), { passive: true });
