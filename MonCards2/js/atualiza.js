'use strict';

// O jogo se atualiza sozinho. De tempos em tempos, e sempre que a pessoa volta para o app, ele olha a versão publicada
// (o ?v= do index.html). Se mudou, recarrega quando nada está acontecendo; se a pessoa está usando, aparece o botão "Atualizar".
const Update = {
  EVERY: 5 * 60000, KEY: 'moncards2-atualizou', mine: Number(document.currentScript.src.split('?v=')[1]) || 0, next: 0, checked: 0, touched: Date.now(),
  versionIn: html => Number(html.match(/js\/app\.js\?v=(\d+)/)?.[1]) || 0,
  // Só quando a pessoa não perde nada: sem luta, janela, foco, pedido no ar ou texto começado.
  free() {
    const typing = [...document.querySelectorAll('input:not([type=checkbox]):not([type=range]), textarea')].some(field => field === document.activeElement || field.value !== field.defaultValue);
    return Boolean(App.state) && !App.state.focus && !App.state.fight && !App.busy && !App.sheet && !App.scene && !touring() && !Battle.stage && !App.pending.length && !typing && Jornada.going === null && !Grove.arrange && !ended.saved;
  },
  async check() {
    if (document.hidden || !navigator.onLine || Date.now() - this.checked < 30000) return;
    this.checked = Date.now();
    try {
      // 'reload' também troca a cópia guardada pelo navegador: a recarga já abre a página nova.
      const response = await fetch('../MonCards2/index.html', { cache: 'reload' });
      if (response.ok) this.next = Math.max(this.next, this.versionIn(await response.text()));
    } catch { /* sem conexão: tenta depois */ }
  },
  // Uma recarga automática por versão: se a página antiga insistir, fica só o botão.
  tried() { try { return Number(sessionStorage.getItem(this.KEY)) >= this.next; } catch { return true; } },
  go() { try { sessionStorage.setItem(this.KEY, this.next); } catch { /* navegação privada */ } location.reload(); },
  tick(back = false) {
    if (this.next <= this.mine) return;
    const free = this.free();
    if (free && !this.tried() && (back || Date.now() - this.touched > 20000)) return this.go();
    let bar = document.getElementById('update');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'update';
      bar.setAttribute('role', 'status');
      bar.innerHTML = '<span>Tem uma versão nova do jogo.</span><button class="btn gold" type="button">Atualizar</button>';
      bar.querySelector('button').onclick = () => this.go();
      document.body.append(bar);
    }
    bar.hidden = !free;
  },
  start() {
    setInterval(() => this.check(), this.EVERY);
    setInterval(() => this.tick(), 2000);
    document.addEventListener('visibilitychange', async () => { if (!document.hidden) { await this.check(); setTimeout(() => this.tick(true), 600); } });
    for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { this.touched = Date.now(); }, true);
    setTimeout(() => this.check().then(() => this.tick(true)), 4000);
  }
};
Update.start();
