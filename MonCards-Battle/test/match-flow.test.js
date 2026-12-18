'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const flow = require('../shared/match-flow.js');

test('nova partida comeca na preparacao privada do jogador 1', () => {
  const state = flow.startMatch();
  assert.equal(state.step, 'p1pick');
  assert.equal(state.handoff, null);
});

test('confirmar jogador 1 passa diretamente para jogador 2', () => {
  const state = flow.startMatch();
  flow.afterTeamSelection(state, 0);
  assert.equal(state.step, 'p2pick');
  assert.equal(state.handoff, null);
});

test('confirmar jogador 2 abre diretamente o confronto unico', () => {
  const state = flow.startMatch();
  state.step = 'p2pick';
  flow.afterTeamSelection(state, 1);
  assert.equal(state.step, 'ready');
  assert.equal(state.handoff, null);
});

test('o confronto nao cria uma etapa de handoff', () => {
  const state = flow.startMatch();
  flow.afterTeamSelection(state, 0);
  flow.afterTeamSelection(state, 1);
  assert.equal(state.step, 'ready');
  assert.equal(state.handoff, null);
});

test('voltar conhece os destinos do novo fluxo', () => {
  const state = flow.startMatch();
  state.step = 'p2pick';
  assert.equal(flow.previousStep(state), 'p1pick');
  state.step = 'ready';
  assert.equal(flow.previousStep(state), 'p2pick');
  state.step = 'result';
  assert.equal(flow.previousStep(state), 'history');
});

test('cancelar partida restaura o estado inicial sem perder estrutura', () => {
  const state = flow.startMatch();
  state.players[0].ids = ['Ignis', 'Magmor', 'Aquilo'];
  state.step = 'p1pick';
  flow.cancelMatch(state);
  assert.equal(state.step, 'home');
  assert.deepEqual(state.players[0].ids, []);
  assert.equal(state.handoff, null);
});
