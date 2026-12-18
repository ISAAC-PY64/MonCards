(function (root) {
  'use strict';

  function createInitialState() {
    return {
      schemaVersion: 2,
      step: 'home',
      players: [
        { name: 'Jogador 1', playerId: 'J1', ids: [], team: [], auth: null, confirmed: false },
        { name: 'Jogador 2', playerId: 'J2', ids: [], team: [], auth: null, confirmed: false }
      ],
      mode: 'normal',
      last: null,
      history: [],
      assets: {},
      betRegistry: { reserved: {}, usedProofIds: {}, usedAuthNonces: {} },
      handoff: null
    };
  }

  function startMatch() {
    const state = createInitialState();
    state.step = 'p1pick';
    return state;
  }

  function setPrivateHandoff(state, nextStep, targetIndex) {
    state.handoff = {
      nextStep,
      targetIndex,
      hiddenStep: state.step,
      createdAt: Date.now()
    };
    state.step = 'handoff';
  }

  function revealPrivateStep(state) {
    if (!state.handoff) return state;
    state.step = state.handoff.nextStep;
    state.handoff = null;
    return state;
  }

  function afterTeamSelection(state, index) {
    if (index === 0) {
      state.handoff = null;
      state.step = 'p2pick';
    } else {
      state.handoff = null;
      state.step = 'ready';
    }
  }

  function afterTeamBuild(state, index) {
    if (index === 0) setPrivateHandoff(state, 'p2build', 1);
    else setPrivateHandoff(state, 'confirm1', 0);
  }

  function afterPlayerConfirmation(state, index) {
    if (index === 0) setPrivateHandoff(state, 'confirm2', 1);
    else setPrivateHandoff(state, 'ready', null);
  }

  function previousStep(state) {
    const transitions = {
      p1pick: 'home',
      p2pick: 'p1pick',
      p1build: 'p1pick',
      p2build: 'p2pick',
      confirm1: 'p2build',
      confirm2: 'confirm1',
      ready: 'p2pick',
      history: 'home',
      result: 'history'
    };
    if (state.step === 'handoff' && state.handoff) {
      return 'home';
    }
    if (Object.prototype.hasOwnProperty.call(transitions, state.step)) {
      return transitions[state.step];
    }
    return 'home';
  }

  function cancelMatch(state) {
    const newState = createInitialState();
    newState.step = 'home';
    Object.keys(state).forEach(key => { delete state[key]; });
    Object.assign(state, newState);
    return state;
  }

  const api = {
    createInitialState,
    startMatch,
    setPrivateHandoff,
    revealPrivateStep,
    afterTeamSelection,
    afterTeamBuild,
    afterPlayerConfirmation,
    previousStep,
    cancelMatch
  };

  root.MonCardsMatchFlow = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
