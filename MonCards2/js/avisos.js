'use strict';

// Notificações com o app fechado. São os mesmos aparelhos inscritos, o mesmo service worker e a mesma marca
// do MonCards (js/avisos.js de lá); aqui só mudam os avisos, que estão em rules/notices.js.
// No computador do dono não há servidor de envio: só a permissão e as preferências funcionam.
const PushNotices = {
  subscribed: false,
  MARK: 'moncards-push',
  supported: () => 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window,
  permission() { return this.supported() ? Notification.permission : 'unsupported'; },
  mark() { try { return localStorage.getItem(this.MARK) || ''; } catch { return ''; } },
  setMark(value) { try { localStorage.setItem(this.MARK, value); } catch { /* navegação privada */ } },
  registration: () => navigator.serviceWorker.getRegistration(new URL('./', document.baseURI).href),

  // O service worker é o do MonCards, que não controla esta página: por isso não dá para usar "ready".
  async ready() {
    const registration = await this.registration() || await navigator.serviceWorker.register('./sw.js');
    if (registration.active) return registration;
    const worker = registration.installing || registration.waiting;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('service worker não ativou')), 20000);
      const check = () => { if (registration.active) { clearTimeout(timer); resolve(); } };
      worker.addEventListener('statechange', check);
      check();
    });
    return registration;
  },

  async register() {
    const { publicKey } = await Net.game('push.key', {});
    if (!publicKey) return false;
    const { pushManager } = await this.ready();
    const options = { userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0)) };
    let subscription;
    try { subscription = await pushManager.subscribe(options); } catch (error) {
      // Inscrição antiga, feita com outra chave: troca pela nova.
      const old = await pushManager.getSubscription();
      if (!old) throw error;
      await old.unsubscribe();
      subscription = await pushManager.subscribe(options);
    }
    const { endpoint, keys } = subscription.toJSON();
    const clean = value => String(value || '').replace(/=+$/, '');
    await Net.game('push.subscribe', { endpoint, p256dh: clean(keys?.p256dh), auth: clean(keys?.auth) });
    this.subscribed = true;
    this.setMark(`${Net.userId}|${endpoint}`);
    return true;
  },

  // Ao entrar: a inscrição do aparelho precisa ser desta conta, e o endereço pode ter mudado.
  async sync() {
    this.subscribed = false;
    if (!this.supported() || Notification.permission !== 'granted') return;
    if (Net.mode === 'local') { this.subscribed = this.mark() === 'eu|local'; return; }
    try {
      const registration = await this.registration();
      const subscription = await registration?.pushManager.getSubscription();
      if (this.mark().split('|')[0] !== Net.userId) { if (subscription) await subscription.unsubscribe(); return; }
      if (subscription && this.mark() === `${Net.userId}|${subscription.endpoint}`) this.subscribed = true;
      else await this.register();
    } catch (error) { console.warn('MonCards: notificações', error); }
  },

  async enable() {
    // A permissão precisa ser pedida direto no toque (exigência do Safari).
    if (await Notification.requestPermission() !== 'granted') { toast('As notificações não foram ativadas.'); return; }
    if (Net.mode === 'local') { this.subscribed = true; this.setMark('eu|local'); }
    else if (!await this.register()) { toast('Não foi possível ativar as notificações neste aparelho.'); return; }
    toast('Notificações ativadas neste aparelho.');
  },

  async disable() {
    try {
      const subscription = Net.mode === 'local' || !this.supported() ? null : await (await this.registration())?.pushManager.getSubscription();
      if (subscription) {
        await Net.game('push.unsubscribe', { endpoint: subscription.endpoint }).catch(() => {});
        await subscription.unsubscribe();
      }
    } catch (error) { console.warn('MonCards: notificações', error); }
    this.subscribed = false;
    this.setMark('');
  }
};

const isAppleMobile = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function noticesHtml() {
  const permission = PushNotices.permission();
  const on = permission === 'granted' && PushNotices.subscribed;
  const text = on ? 'Ativadas neste aparelho, mesmo com o app fechado.' : {
    denied: 'Bloqueadas neste aparelho. Para ativar, libere as notificações do MonCards nos ajustes do navegador ou do aparelho.',
    unsupported: isAppleMobile()
      ? 'No iPhone e no iPad, as notificações funcionam com o MonCards instalado: toque em Compartilhar → Adicionar à Tela de Início, abra por lá e volte aqui (iOS 16.4 ou mais novo).'
      : 'Este navegador não recebe notificações.'
  }[permission] || 'Saiba quando o foco termina e quando um amigo manda mensagem, mesmo com o app fechado.';
  const settings = MC2Notices.settingsOf(App.state.settings);
  const check = (key, label) => `<label class="check"><input type="checkbox" data-notice="${key}" ${settings[key] ? 'checked' : ''}> ${label}</label>`;
  return `<section class="notices"><h3>Notificações</h3><p class="muted">${text}</p>
    ${on ? `${check('focus', 'Avisar quando o foco terminar')}${check('friends', 'Avisar sobre convites, mensagens e torcida dos amigos')}${check('streak', 'Avisar à noite se ainda falta focar para a sequência')}${check('study', 'Lembrar de focar, se eu ainda não foquei no dia')}
      <label class="notice-hour">Horário do lembrete <select data-notice="hour" ${settings.study ? '' : 'disabled'}>${MC2Notices.STUDY_HOURS.map(hour => `<option value="${hour}" ${hour === settings.hour ? 'selected' : ''}>${MonCardsI18n.lang === 'en' ? `${hour}:00` : `${hour} h`}</option>`).join('')}</select></label>
      <p class="muted">Nada é enviado das 22 h às 8 h.</p><button class="btn alt" type="button" data-act="notices-off">Desativar neste aparelho</button>`
    : ['default', 'granted'].includes(permission) ? '<button class="btn" type="button" data-act="notices-on">Ativar notificações</button>' : ''}</section>`;
}
const redrawAccount = () => { if (App.sheet?.kind === 'conta') drawSheet(); };

const noticeHandlers = {
  async 'notices-on'() {
    try { await PushNotices.enable(); } catch (error) { console.warn('MonCards: notificações', error); toast('Não foi possível ativar as notificações neste aparelho.'); }
    redrawAccount();
  },
  async 'notices-off'() { await PushNotices.disable(); toast('Notificações desativadas neste aparelho.'); redrawAccount(); }
};
document.addEventListener('change', async event => {
  const { target } = event;
  if (target.id === 'language') { MonCardsI18n.save(target.value); location.reload(); return; }
  const key = target.dataset?.notice;
  if (!key) return;
  if (await act('settings.notifications', { [key]: key === 'hour' ? Number(target.value) : target.checked })) toast('Preferência salva.');
  // Os convites de amizade saem da função "game", que tem a própria preferência.
  if (key === 'friends' && Net.mode === 'online') Net.game('settings.notifications', { battle: target.checked }).catch(() => {});
  redrawAccount();
});

// Toque numa notificação: abre a seção indicada (?secao= ou mensagem do service worker).
function openSection(section) {
  if (!['focar', 'amigos'].includes(section) || !App.state?.demoDone || App.state.focus || App.sheet || Battle.stage) return;
  App.view = section; App.people = []; App.person = null; painted = '';
  render();
  if (section === 'amigos') refreshSocial();
}
navigator.serviceWorker?.addEventListener('message', event => { if (event.data?.type === 'moncards-open-section') openSection(event.data.section); });
navigator.serviceWorker?.startMessages?.();
