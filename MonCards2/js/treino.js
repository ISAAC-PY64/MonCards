'use strict';

// O treino antes da primeira luta, em 3D: o primeiro monstro bate no boneco, na própria parada, com a mesma cena das lutas (mundo/src/9luta.js).
// Só mostra: dura o tempo de sempre (N.training) e o prêmio vem do servidor no fim. Sem o 3D, vale a janela com a animação desenhada.

const Drill = { box: null, stop: null };

// Devolve false se o 3D não estiver à mão.
async function drill3d(stop) {
  if (!journeyOn() || !Jornada.api || Drill.box) return false;
  const [monster] = G.activeMonsters(App.state);
  const look = { ...beastOf(monster.id, monster.variant), elemento: def(monster.id).element };
  closeSheet();
  if (App.sheet) return false;
  App.scene = 'treino';
  const box = Drill.box = Object.assign(document.createElement('dialog'), { className: 'scene-box drill-box' });
  Drill.stop = stop;
  box.setAttribute('aria-label', 'Treino');
  draw(box, `<p class="l3-wait" role="status">Preparando o treino…</p><div class="drill-foot"><b>${esc(def(monster.id).name)} está treinando</b><div class="drill-bar"><i></i></div>
    <button class="btn alt" type="button" data-act="drill-stop">Parar</button>${devSkips(['train', 'Pular o treino', stop])}</div>`);
  box.addEventListener('cancel', event => { event.preventDefault(); endDrill(); render(); });
  document.body.append(box);
  document.body.classList.add('fight-3d');
  box.showModal();
  const alive = () => Drill.box === box;
  const world = (name, ...values) => { try { return Jornada.api?.[name](...values); } catch (error) { console.error(error); return null; } };
  let ready = false;
  try { ready = await Promise.race([Jornada.api.abrirLuta({ parada: stop, lados: [[look], [{ id: 'Boneco', elemento: 'Normal' }]], ativos: [0, 0], quem: null }), pause(15000)]); } catch (error) { console.error(error); }
  if (!alive()) return true;
  if (!ready) { endDrill(); return false; }
  const foot = box.querySelector('.drill-foot');
  world('espacoLuta', 0, foot.offsetHeight);
  world('entrada');
  pulseWorld();
  box.querySelector('.l3-wait').remove();
  // O fim do treino vem do relógio, não das animações: ele termina mesmo se o desenho falhar.
  const seconds = N.training.seconds;
  box.querySelector('.drill-bar i').style.animationDuration = `${seconds}s`;
  box.classList.add('is-on');
  const after = (time, run) => setTimeout(() => { if (alive()) run(); }, time * 1000);
  const hit = strong => { world('golpe', { lado: 0, i: 0, alvo: 0, ms: 620 }); after(.32, () => world('acerto', { lado: 0, i: 0, alvo: 0, critico: strong, forte: strong })); };
  [.7, 1.5, 2.3].forEach((time, index) => after(time, () => hit(index === 2)));
  after(3.2, () => world('poder', { lado: 0, i: 0, alvo: 0 }));
  after(3.7, () => world('acerto', { lado: 0, i: 0, alvo: 0, critico: true, forte: true }));
  after(4.5, () => hit(true));
  after(5.2, () => world('fim', 0));
  after(seconds, finishDrill);
  return true;
}
const pause = time => new Promise(done => { setTimeout(done, time, false); });
async function finishDrill() {
  const { box, stop } = Drill;
  const result = await act('stop.training', { stop });
  if (Drill.box !== box) return;
  endDrill();
  if (result) openSheet('treinado', result); else render();
}
// Parar no meio cancela o treino; nada é perdido.
function endDrill() {
  if (!Drill.box) return;
  Drill.box.remove();
  Drill.box = null;
  App.scene = null;
  document.body.classList.remove('fight-3d');
  try { Jornada.api?.fecharLuta(); } catch (error) { console.error(error); }
}
const drillHandlers = { 'drill-stop'() { endDrill(); render(); } };
