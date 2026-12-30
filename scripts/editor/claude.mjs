// A conversa com o Claude Code instalado neste computador, com a conta e o plano do dono.
// Ele recebe texto e imagens e devolve texto. Não tem nenhuma ferramenta (--tools ""), não lê o projeto e não grava nada.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

export function acharClaude() {
  if (process.env.CLAUDE_EXE) return process.env.CLAUDE_EXE; const exe = process.platform === 'win32' ? 'claude.exe' : 'claude', numero = n => (n.match(/\d+/g) || []).slice(0, 3).reduce((t, x) => t * 10000 + Number(x), 0);
  const achados = []; for (const casa of ['.vscode', '.vscode-insiders', '.cursor']) { const pasta = join(homedir(), casa, 'extensions'); if (existsSync(pasta)) for (const n of readdirSync(pasta)) if (n.startsWith('anthropic.claude-code-')) { const c = join(pasta, n, 'resources', 'native-binary', exe); if (existsSync(c)) achados.push([numero(n.slice(22)), c]); } }
  if (achados.length) return achados.sort((a, b) => b[0] - a[0])[0][1]; const local = join(homedir(), '.local', 'bin', exe); return existsSync(local) ? local : null;
}
const ERRO = t => Object.assign(new Error(t), { amigavel: true });
export function conversar({ guia, modelo = 'opus', esforco = 'high' }) {
  const programa = acharClaude(); if (!programa) throw ERRO('Não encontrei o Claude Code neste computador. Ele vem com a extensão do Claude no VS Code.');
  const pasta = mkdtempSync(join(tmpdir(), 'escultor-')), arquivo = join(pasta, 'guia.txt'); writeFileSync(arquivo, guia);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDECODE|CLAUDE_CODE_|CLAUDE_AGENT|ANTHROPIC_|MCP_)/.test(k))); env.CLAUDE_CODE_MAX_OUTPUT_TOKENS = '64000';
  const p = spawn(programa, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', '--verbose', '--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence', '--system-prompt-file', arquivo, '--model', modelo, '--effort', esforco], { cwd: pasta, env, windowsHide: true });
  let resto = '', erros = '', vez = null, fechada = false; const acabar = (como, v) => { const q = vez; vez = null; if (q) { clearTimeout(q.relogio); q[como](v); } };
  p.stdout.setEncoding('utf8'); p.stderr.setEncoding('utf8'); p.stderr.on('data', t => { erros = (erros + t).slice(-2000); });
  p.stdout.on('data', t => {
    resto += t; const linhas = resto.split('\n'); resto = linhas.pop();
    for (const l of linhas) { let m; try { m = JSON.parse(l); } catch { continue; } if (!vez) continue; const d = m.type === 'stream_event' && m.event?.delta; if (d) { if (d.type === 'thinking_delta') vez.andar?.('pensando', vez.pensou += (d.thinking || '').length || 1); if (d.type === 'text_delta') { vez.texto += d.text; vez.andar?.('escrevendo', vez.texto.length); } } if (m.type === 'result') { if (m.is_error || m.subtype !== 'success') { console.error('Claude:', m.subtype, String(m.result || '').slice(0, 500)); acabar('erro', ERRO(/limit|quota|429/i.test(m.result || '') ? 'O limite de uso do seu plano do Claude acabou por agora. Tente de novo mais tarde: o que já foi feito está guardado.' : /log ?in|auth|401|credential/i.test(m.result || '') ? 'O Claude deste computador não está conectado. Abra o Claude no VS Code, entre na sua conta e tente de novo.' : 'O Claude não conseguiu responder. Tente de novo.')); } else acabar('ok', String(m.result || vez.texto)); } }
  });
  p.on('error', e => { fechada = true; console.error(e); acabar('erro', ERRO('Não consegui abrir o Claude deste computador.')); });
  p.on('close', c => { fechada = true; if (vez) console.error('Claude fechou:', c, erros); acabar('erro', ERRO('A conversa com o Claude foi interrompida. O que já foi feito está guardado.')); });
  return {
    viva: () => !fechada, fechar() { fechada = true; p.stdin.end(); setTimeout(() => p.kill(), 1500).unref(); },
    dizer(texto, imagens = [], andar) { if (fechada) return Promise.reject(ERRO('A conversa com o Claude já terminou.')); if (vez) return Promise.reject(ERRO('O Claude ainda está trabalhando.')); return new Promise((ok, erro) => { vez = { ok, erro, andar, texto: '', pensou: 0, relogio: setTimeout(() => { acabar('erro', ERRO('O Claude demorou demais para responder. Tente de novo.')); p.kill(); }, 25 * 60000) }; p.stdin.write(`${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: texto }, ...imagens.map(i => ({ type: 'image', source: { type: 'base64', media_type: i.tipo, data: i.dados } }))] } })}\n`); }); }
  };
}
/* o JSON de dentro da resposta */
export function lerJson(t) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch { return null; } }
