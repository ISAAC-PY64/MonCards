'use strict';

// Notificações que chegam com o site fechado (Web Push). O navegador inscreve o aparelho, a Edge
// Function guarda a inscrição e envia; o que avisar e quando está em shared/notifications.js.
// No modo local não há servidor de envio: só a permissão e as preferências funcionam.

const PushNotices = {
  subscribed: false,
  MARK: 'moncards-push', // conta e endereço inscritos neste aparelho
  supported: () => 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window,
  permission() { return this.supported() ? Notification.permission : 'unsupported'; },
  mark() { try { return localStorage.getItem(this.MARK) || ''; } catch { return ''; } },
  setMark(value) { try { localStorage.setItem(this.MARK, value); } catch { /* navegação privada */ } },
  async subscription() {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration ? registration.pushManager.getSubscription() : null;
  },

  async register({ quiet = false } = {}) {
    if (Backend.mode === 'local') { this.subscribed = true; return true; }
    const key = await run('push.key', {}, { quiet });
    if (!key?.publicKey) return false;
    const registration = await navigator.serviceWorker.ready;
    const options = { userVisibleOnly: true, applicationServerKey: MonCardsPushKey(key.publicKey) };
    let subscription;
    try {
      subscription = await registration.pushManager.subscribe(options);
    } catch (error) {
      // Inscrição antiga, feita com outra chave: troca pela nova.
      const old = await registration.pushManager.getSubscription();
      if (!old) throw error;
      await old.unsubscribe();
      subscription = await registration.pushManager.subscribe(options);
    }
    const { endpoint, keys } = subscription.toJSON();
    const clean = value => String(value || '').replace(/=+$/, '');
    const result = await run('push.subscribe', { endpoint, p256dh: clean(keys?.p256dh), auth: clean(keys?.auth) }, { quiet });
    if (!result) return false;
    this.subscribed = true;
    this.setMark(`${myId()}|${endpoint}`);
    return true;
  },

  // Ao entrar: confere se a inscrição do aparelho ainda é desta conta e se o endereço mudou.
  async sync() {
    this.subscribed = false;
    if (!this.supported() || Notification.permission !== 'granted') return;
    try {
      if (Backend.mode === 'local') { this.subscribed = this.mark() === `${myId()}|local`; return; }
      const [owner] = this.mark().split('|');
      const subscription = await this.subscription();
      if (owner !== myId()) {
        // Outra conta usava este aparelho: os avisos dela não podem aparecer aqui.
        if (subscription) await subscription.unsubscribe();
        return;
      }
      if (subscription && this.mark() === `${myId()}|${subscription.endpoint}`) { this.subscribed = true; return; }
      await this.register({ quiet: true });
    } catch (error) {
      console.warn('MonCards: notificações', error);
    }
  },

  async enable() {
    // A permissão precisa ser pedida direto no toque (exigência do Safari).
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') { toast('As notificações não foram ativadas.'); render(); return; }
    const done = await this.register();
    if (done && Backend.mode === 'local') this.setMark(`${myId()}|local`);
    if (done) toast('Notificações ativadas neste aparelho.');
    Notices.updateBadge(App.challenges);
    render();
  },

  async disable({ quiet = false } = {}) {
    try {
      const subscription = Backend.mode === 'local' || !this.supported() ? null : await this.subscription();
      if (subscription) {
        await run('push.unsubscribe', { endpoint: subscription.endpoint }, { quiet: true });
        await subscription.unsubscribe();
      }
    } catch (error) {
      console.warn('MonCards: notificações', error);
    }
    this.subscribed = false;
    this.setMark('');
    if (!quiet) { toast('Notificações desativadas neste aparelho.'); render(); }
  },

  panelHtml() {
    const permission = this.permission();
    const on = permission === 'granted' && this.subscribed;
    const text = on
      ? (Backend.mode === 'local' ? 'Ativadas. No modo local nada é enviado com o site fechado: use o botão da aba Testes para ver como ficam.' : 'Ativadas neste aparelho, mesmo com o MonCards fechado.')
      : {
        denied: 'Bloqueadas neste aparelho. Para ativar, libere as notificações do MonCards nos ajustes do navegador ou do aparelho.',
        unsupported: isAppleMobile()
          ? 'No iPhone e no iPad, as notificações funcionam com o MonCards instalado: toque em Compartilhar → Adicionar à Tela de Início, abra por lá e volte aqui (iOS 16.4 ou mais novo).'
          : 'Este navegador não recebe notificações. Os avisos de batalha continuam aparecendo dentro do site.'
      }[permission] || 'Receba lembretes de estudo e avisos de batalha, mesmo com o MonCards fechado.';
    const settings = MonCardsNotifications.settingsOf(App.state.settings);
    const check = (key, label) => `<label class="check"><input type="checkbox" id="push-${key}" data-push-setting="${key}" ${settings[key] ? 'checked' : ''}> ${label}</label>`;
    return `<div class="panel" id="pushPanel"><h2>Notificações</h2><p class="muted">${esc(text)}</p>
      ${on ? `${check('study', 'Lembrar de estudar, se eu ainda não estudei no dia')}
        <label for="push-hour">Horário do lembrete</label>
        <select id="push-hour" data-push-setting="hour" ${settings.study ? '' : 'disabled'}>${MonCardsNotifications.STUDY_HOURS.map(hour => `<option value="${hour}" ${hour === settings.hour ? 'selected' : ''}>${MonCardsI18n.lang === 'en' ? `${hour}:00` : `${hour} h`}</option>`).join('')}</select>
        ${check('streak', 'Avisar à noite quando a sequência for acabar')}
        ${check('battle', 'Avisar sobre desafios e resultados de batalha')}
        <p class="muted">Nada é enviado das 22 h às 8 h. Estas escolhas valem para todos os seus aparelhos.</p>
        <button class="btn alt" id="disablePush" type="button">Desativar neste aparelho</button>`
      : permission === 'default' || permission === 'granted' ? '<button class="btn" id="enablePush" type="button">Ativar notificações</button>' : ''}</div>`;
  }
};

// Chave pública em bytes, como o navegador pede.
function MonCardsPushKey(value) {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

async function pushClick(target) {
  if (target.id !== 'enablePush' && target.id !== 'disablePush') return false;
  target.disabled = true;
  try {
    if (target.id === 'enablePush') await PushNotices.enable();
    else await PushNotices.disable();
  } catch (error) {
    console.warn('MonCards: notificações', error);
    toast('Não foi possível ativar as notificações neste aparelho.');
    render();
  }
  return true;
}

document.addEventListener('change', async event => {
  const key = event.target.dataset?.pushSetting;
  if (!key) return;
  if (App.busy) { render(); return; }
  const value = key === 'hour' ? Number(event.target.value) : event.target.checked;
  if (await run('settings.notifications', { [key]: value })) toast('Preferência salva.');
});
