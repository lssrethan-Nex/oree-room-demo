(() => {
  'use strict';

  const STORAGE_KEY = 'oree-room-v2-state';
  const emptyState = { preference: '', question: null, appointment: null };
  const scrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  let state = loadState();
  let previousPreference = '';
  let toastTimer;

  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return { ...emptyState, ...parsed };
    } catch {
      return { ...emptyState };
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    renderState();
  }

  function showToast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 3200);
  }

  function renderState() {
    const selected = state.preference || 'Aucune piste choisie';
    $('#summaryPreference').textContent = selected;
    $('#summaryQuestion').textContent = state.question
      ? `${state.question.subject} — ${state.question.text}`
      : 'Aucune question ajoutée';
    $('#summaryAppointment').textContent = state.appointment
      ? `${state.appointment.mode} — ${state.appointment.slots.join(', ')}`
      : 'Aucune demande préparée';

    const count = [state.preference, state.question, state.appointment].filter(Boolean).length;
    $('#selectionBadge').textContent = String(count);
    $('#selectionBadge').setAttribute('aria-label', `${count} élément${count > 1 ? 's' : ''} dans la sélection`);

    $$('.preference').forEach((button) => {
      const selectedButton = button.dataset.preference === state.preference;
      button.setAttribute('aria-pressed', String(selectedButton));
      button.textContent = selectedButton ? 'Piste sélectionnée' : 'Choisir cette piste';
    });

    const dock = $('#selectionDock');
    dock.hidden = !state.preference;
    if (state.preference) $('#dockTitle').textContent = `${state.preference} est votre piste préférée.`;
  }

  function prefillForms() {
    if (state.question) {
      $('#questionSubject').value = state.question.subject;
      $('#questionText').value = state.question.text;
      $('#questionAck').checked = true;
      $('#questionCount').textContent = String(state.question.text.length);
    }
    if (state.appointment) {
      const mode = $(`input[name="mode"][value="${CSS.escape(state.appointment.mode)}"]`);
      if (mode) mode.checked = true;
      $$('input[name="slot"]').forEach((input) => {
        input.checked = state.appointment.slots.includes(input.value);
      });
      $('#appointmentNote').value = state.appointment.note || '';
      $('#appointmentAck').checked = true;
    }
  }

  function activateTab(tab, moveFocus = false, ensureVisible = true) {
    const key = tab.dataset.scenario;
    $$('[role="tab"]').forEach((item) => {
      const active = item === tab;
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    });
    $$('.scenario-panel').forEach((panel) => { panel.hidden = panel.dataset.panel !== key; });
    const index = $$('[role="tab"]').indexOf(tab);
    $('#scenarioPosition').textContent = `Proposition ${index + 1} sur 3`;
    if (ensureVisible) tab.scrollIntoView({ behavior: scrollBehavior, block: 'nearest', inline: 'center' });
    if (moveFocus) tab.focus();
  }

  function revealPanel(id, focus = true) {
    $$('.form-panel').forEach((panel) => { panel.hidden = panel.id !== id; });
    $$('[data-reveal]').forEach((button) => {
      button.setAttribute('aria-expanded', String(button.dataset.reveal === id));
    });
    const panel = document.getElementById(id);
    panel.hidden = false;
    if (focus) {
      panel.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
      const target = $('select, input, textarea', panel);
      if (target) setTimeout(() => target.focus(), 250);
    }
  }

  function clearInvalid(input) {
    input.removeAttribute('aria-invalid');
  }

  function setInvalid(input, errorId) {
    input.setAttribute('aria-invalid', 'true');
    const current = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (!current.includes(errorId)) current.push(errorId);
    input.setAttribute('aria-describedby', current.join(' '));
  }

  function validateQuestion() {
    const text = $('#questionText');
    const ack = $('#questionAck');
    const error = $('#questionError');
    clearInvalid(text);
    clearInvalid(ack);
    error.textContent = '';
    if (text.value.trim().length < 10) {
      error.textContent = 'Ajoutez au moins 10 caractères pour préciser votre question.';
      setInvalid(text, 'questionError');
      text.focus();
      return false;
    }
    if (!ack.checked) {
      error.textContent = 'Confirmez que vous avez compris le fonctionnement de la démonstration.';
      setInvalid(ack, 'questionError');
      ack.focus();
      return false;
    }
    return true;
  }

  function validateAppointment() {
    const modes = $$('input[name="mode"]');
    const slots = $$('input[name="slot"]');
    const ack = $('#appointmentAck');
    const error = $('#appointmentError');
    [...modes, ...slots, ack].forEach(clearInvalid);
    error.textContent = '';
    if (!modes.some((input) => input.checked)) {
      error.textContent = 'Choisissez une modalité d’échange.';
      modes.forEach((input) => setInvalid(input, 'appointmentError'));
      modes[0].focus();
      return false;
    }
    if (!slots.some((input) => input.checked)) {
      error.textContent = 'Choisissez au moins un créneau fictif.';
      slots.forEach((input) => setInvalid(input, 'appointmentError'));
      slots[0].focus();
      return false;
    }
    if (!ack.checked) {
      error.textContent = 'Confirmez qu’aucun rendez-vous réel ne sera réservé.';
      setInvalid(ack, 'appointmentError');
      ack.focus();
      return false;
    }
    return true;
  }

  $$('.scenario-tabs [role="tab"]').forEach((tab, index, tabs) => {
    tab.addEventListener('click', () => activateTab(tab));
    tab.addEventListener('keydown', (event) => {
      let next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      activateTab(tabs[next], true);
    });
  });

  $$('.preference').forEach((button) => {
    button.addEventListener('click', () => {
      previousPreference = state.preference;
      state.preference = button.dataset.preference;
      saveState();
      showToast(`${state.preference} ajoutée à votre sélection.`);
    });
  });

  $('#undoPreference').addEventListener('click', () => {
    state.preference = previousPreference;
    saveState();
    showToast(previousPreference ? `Retour à ${previousPreference}.` : 'Préférence retirée.');
  });

  $$('[data-reveal]').forEach((button) => button.addEventListener('click', () => revealPanel(button.dataset.reveal)));
  $$('[data-close]').forEach((button) => button.addEventListener('click', () => {
    document.getElementById(button.dataset.close).hidden = true;
    $$('[data-reveal]').forEach((trigger) => trigger.setAttribute('aria-expanded', 'false'));
    const trigger = $(`[data-reveal="${button.dataset.close}"]`);
    if (trigger) trigger.focus();
  }));

  $('#questionText').addEventListener('input', (event) => {
    $('#questionCount').textContent = String(event.target.value.length);
    clearInvalid(event.target);
    $('#questionError').textContent = '';
  });
  $('#questionAck').addEventListener('change', (event) => clearInvalid(event.target));
  $$('input[name="mode"], input[name="slot"], #appointmentAck').forEach((input) => input.addEventListener('change', () => {
    clearInvalid(input);
    $('#appointmentError').textContent = '';
  }));

  $('#questionForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateQuestion()) return;
    state.question = { subject: $('#questionSubject').value, text: $('#questionText').value.trim() };
    saveState();
    $('#questionSuccess').hidden = false;
    showToast('Question ajoutée à votre sélection.');
  });

  $('#appointmentForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!validateAppointment()) return;
    state.appointment = {
      mode: $('input[name="mode"]:checked').value,
      slots: $$('input[name="slot"]:checked').map((input) => input.value),
      note: $('#appointmentNote').value.trim()
    };
    saveState();
    $('#appointmentSuccess').hidden = false;
    showToast('Demande ajoutée à votre sélection.');
  });

  $('#changePreference').addEventListener('click', () => {
    $('#scenarios').scrollIntoView({ behavior: scrollBehavior });
    setTimeout(() => $('.scenario-tabs [role="tab"][aria-selected="true"]').focus(), 300);
  });
  $('#editQuestion').addEventListener('click', () => {
    $('#preparer').scrollIntoView({ behavior: scrollBehavior });
    revealPanel('questionPanel', false);
    setTimeout(() => $('#questionText').focus(), 300);
  });
  $('#editAppointment').addEventListener('click', () => {
    $('#preparer').scrollIntoView({ behavior: scrollBehavior });
    revealPanel('appointmentPanel', false);
    setTimeout(() => $('input[name="mode"]').focus(), 300);
  });

  $('#printButton').addEventListener('click', () => window.print());
  $('#preparePrint').addEventListener('click', () => window.print());
  $('#resetButton').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_KEY);
    state = { ...emptyState };
    $('#questionForm').reset();
    $('#appointmentForm').reset();
    $('#questionSuccess').hidden = true;
    $('#appointmentSuccess').hidden = true;
    $('#questionCount').textContent = '0';
    $$('.form-error').forEach((item) => { item.textContent = ''; });
    $$('[aria-invalid="true"]').forEach(clearInvalid);
    renderState();
    showToast('Vos choix ont été effacés.');
  });

  $('#demoInfoButton').addEventListener('click', (event) => {
    const panel = $('#demoInfo');
    panel.hidden = !panel.hidden;
    event.currentTarget.setAttribute('aria-expanded', String(!panel.hidden));
  });

  const observedSections = $$('main > section[id], .compare-wrap[id]');
  const navigationLinks = $$('a[href^="#"]', document).filter((link) => ['#projet', '#scenarios', '#comparaison', '#preparer', '#synthese'].includes(link.getAttribute('href')));
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      navigationLinks.forEach((link) => {
        if (link.getAttribute('href') === `#${visible.target.id}`) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      });
    }, { rootMargin: '-25% 0px -60% 0px', threshold: [0, .1, .3] });
    observedSections.forEach((section) => observer.observe(section));
  }

  prefillForms();
  if (state.preference) {
    const selectedTab = $(`[role="tab"][data-scenario="${state.preference === 'Clairière' ? 'a' : state.preference === 'Canopée' ? 'b' : 'c'}"]`);
    if (selectedTab) activateTab(selectedTab, false, false);
  }
  renderState();
})();
