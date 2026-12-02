(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const text = $('feeling-text');
  const breathing = mountMindGuardBreathing({host:$('take-a-breath'),openButton:$('open-breathing'),returnTarget:text});
  const labels = [
    ['anxiety','Anxious'], ['sadness','Sad'], ['loneliness','Lonely'], ['anger','Angry'],
    ['fear','Scared'], ['embarrassment','Embarrassed'], ['stress','Stressed or tired'], ['confusion','Confused'], ['overwhelm','Overwhelmed'],
    ['numbness','Numb'], ['hopefulness','Hopeful'], ['calm','Calm'],
    ['joy','Happy'], ['unsure','Not sure yet']
  ];
  let selected = new Set();
  let quickSelected = new Set();
  let result = null;
  let analyzedText = '';
  let confirmed = false;
  let followDone = false;
  let followReply = '';
  let voiceState = 'idle';
  let speech = null;
  let currentView = '';
  let contact = '';
  let disposed = false;
  let protectionState = null;
  const hasUrgent = () => protectionState?.destination === 'safety' || result?.safety?.level === 'urgent' || result?.routing?.path === 'C';
  const needsProtection = () => Boolean(protectionState) || hasUrgent();
  function rememberProtection(candidate) {
    if (candidate?.safety?.requiresHumanReview || candidate?.routing?.path === 'C') {
      protectionState = { destination: 'safety', message: candidate.safety?.message || 'Please reach a trusted adult who can help check your safety.' };
    } else if (candidate?.environment?.status === 'reported' && !protectionState) {
      protectionState = { destination: 'support', message: 'You described possible exclusion or harm. You deserve protection and a person who listens. Ordinary chat and practice are paused until you explicitly clear this page.' };
    }
    return needsProtection();
  }
  function pauseForProtection(candidate) {
    if (!rememberProtection(candidate)) return false;
    if (candidate) result = candidate;
    $('result').hidden = true;
    $('safety-signal').hidden = false;
    $('safety-message').textContent = protectionState?.message || 'Human support comes first. This page cannot check that you are safe.';
    $('analysis-status').textContent = 'Ordinary chat and practice are paused. Editing your words does not reset this support step. You can ask a safe adult for help or explicitly clear the page.';
    showView(protectionState?.destination || 'safety');
    return true;
  }
  // Do not restore private form drafts on an ordinary refresh or browser back navigation.
  for (const id of ['feeling-text','follow-answer','contact-text','voice-age','situation']) $(id).value = '';
  $('voice-consent').checked = false;
  $('include-transcript').checked = false;

  function clearSpeech() {
    speech?.cancel();
    speech = null;
    $('stop-reading').hidden = true;
    $('read-prompt').disabled = false;
  }
  document.addEventListener('mindguard:mascotvoice', clearSpeech);

  function invalidate() {
    if (!result) return;
    result = null;
    confirmed = false;
    followDone = false;
    followReply = '';
    analyzedText = '';
    $('result').hidden = true;
    $('safety-signal').hidden = !needsProtection();
    $('support-recommendation').hidden = true;
    $('contact-card').hidden = true;
    $('include-transcript').checked = false;
    $('contact-text').value = '';
    clearSpeech();
    $('analysis-status').textContent = needsProtection()
      ? 'Your words have changed. Human support still comes first; editing does not clear the safety step.'
      : 'Your words have changed. You can review them when you are ready.';
  }

  const voice = mountMindGuardVoice({
    textarea: text,
    startButton: $('voice-start'), stopButton: $('voice-stop'), status: $('voice-status'),
    onDraft() {
      // Browser recognition can exceed an HTML maxlength; limit the actual draft too.
      if (text.value.length > 1500) {
        text.value = text.value.slice(0, 1500);
        voice.stop();
      }
      invalidate();
    },
    onState(state) {
      voiceState = state;
      $('analyze').disabled = state !== 'idle';
    }
  });
  for (const id of ['open-breathing','mg-breath-start']) $(id).addEventListener('click', () => {
    voice.stop();
    clearSpeech();
  });

  function voicePermission() {
    if ($('voice-age').value === '13') {
      $('voice-status').textContent = 'Microphone input for age 13 is unavailable in this prototype. Guardian consent verification is not connected yet. You can type or choose a feeling.';
      return false;
    }
    if ($('voice-age').value !== '14-15') {
      $('voice-status').textContent = 'Choose your age group first. You can keep typing instead.';
      return false;
    }
    if (!$('voice-consent').checked) {
      $('voice-status').textContent = 'Please read the audio notice and choose whether to allow this session. You can type instead.';
      return false;
    }
    return true;
  }
  $('voice-start').addEventListener('click', () => {
    if (disposed || !voicePermission()) return;
    clearSpeech();
    window.MindGuardMascot?.stop?.();
    breathing.pause();
    voice.start();
  });
  for (const id of ['voice-age','voice-consent']) $(id).addEventListener('change', () => {
    voice.cancel();
    clearSpeech();
    if (id === 'voice-age') $('voice-consent').checked = false;
  });
  text.addEventListener('input', invalidate);
  $('situation').addEventListener('change', invalidate);

  function renderChoices(container, set, handler) {
    container.replaceChildren();
    labels.forEach(([id, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.emotion = id;
      button.setAttribute('aria-pressed', String(set.has(id)));
      button.addEventListener('click', () => {
        if (id === 'unsure') {
          set.clear();
          set.add('unsure');
        } else {
          set.delete('unsure');
          if (set.has(id)) set.delete(id); else set.add(id);
        }
        container.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(set.has(item.dataset.emotion))));
        handler?.();
      });
      container.append(button);
    });
  }
  renderChoices($('quick-feelings'), quickSelected, invalidate);

  function showView(name, focus = true) {
    if (name === 'reflect') name = 'companion'; // Preserve old shared links after removing the worksheet.
    if (!['express','companion','otter','simulator','support','privacy','safety'].includes(name)) name = 'express';
    if (['simulator','companion','otter'].includes(name) && needsProtection()) name = protectionState?.destination || 'safety';
    if (currentView !== name) { voice.cancel(); clearSpeech(); }
    if (currentView !== name) $('back-to-feelings').hidden = true;
    currentView = name;
    document.body.classList.toggle('chat-view', name === 'companion');
    if (name !== 'express') breathing.pause();
    document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.dataset.panel !== name; });
    document.querySelectorAll('.tabs [data-view]').forEach(button => {
      if (button.dataset.view === name || (name === 'otter' && button.dataset.view === 'express')) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
    history.replaceState(null, '', '#' + name);
    document.dispatchEvent(new CustomEvent('mindguard:viewchange', {detail:name}));
    if (focus) (name === 'express' ? $('otter-home-title') : $(name + '-title'))?.focus({preventScroll:true});
    if (focus) document.querySelector('[data-panel="' + name + '"]').scrollIntoView({block:'start'});
    if (name === 'support') updateRecommendation();
  }
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
  $('talk-about-feelings').addEventListener('click', () => {
    if (!result || disposed) return;
    const pendingAnswer = $('follow-answer').value.trim();
    if (pendingAnswer && pauseForProtection(analyzeEmotions(pendingAnswer, 'en'))) return;
    showView('companion');
    if (currentView !== 'companion') return;
    $('back-to-feelings').hidden = false;
    // Express writing stays private; chat starts under its own consent notice.
  });
  $('back-to-feelings').addEventListener('click', () => {
    showView('express', false);
    $('talk-about-feelings').focus({preventScroll:true});
    $('talk-about-feelings').scrollIntoView({block:'center'});
  });
  document.querySelectorAll('.brand').forEach(link => link.addEventListener('click', event => {
    event.preventDefault(); showView('express');
  }));
  window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

  function updateRecommendation() {
    const node = $('support-recommendation');
    node.hidden = !result && !protectionState;
    if (protectionState) { node.textContent = protectionState.message + ' This page cannot contact live staff.'; return; }
    if (!result) return;
    const routing = result.routing || {};
    const reason = routing.path === 'B' ? routing.reason : result.support?.reason;
    node.textContent = hasUrgent()
      ? 'You may need someone with you now. Open Get help now. This page cannot connect you to live staff.'
      : (reason || 'You choose who to trust. This page can help you prepare what to say.');
  }

  function showResult() {
    rememberProtection(result);
    confirmed = false;
    followDone = false;
    followReply = '';
    $('follow-answer').value = '';
    $('follow-reply-controls').hidden = true;
    $('understanding-controls').hidden = false;
    $('confirmation-status').textContent = '';
    $('contact-card').hidden = true;
    $('include-transcript').checked = false;
    $('result-title').textContent = 'Feelings I noticed in your words';
    $('result-summary').textContent = result.summary;
    $('follow-question').textContent = 'Do these feelings sound right to you?';
    $('classification-method').textContent = 'These suggestions use words you wrote or feelings you chose. Simple rules can miss things or get them wrong. You decide what fits.';
    renderChoices($('emotion-choices'), selected, () => {
      confirmed = false;
      followDone = false;
      followReply = '';
      $('follow-answer').value = '';
      $('contact-text').value = '';
      $('understanding-controls').hidden = false;
      $('follow-reply-controls').hidden = true;
      $('follow-question').textContent = 'Do the updated feelings sound right?';
      $('confirmation-status').textContent = 'Updated with your choices.';
      $('include-transcript').checked = false;
      $('contact-card').hidden = true;
    });
    $('result').hidden = needsProtection();
    $('safety-signal').hidden = !needsProtection() && result.safety?.level !== 'check';
    $('safety-message').textContent = result.safety?.message || 'You can ask a trusted adult to help check what is happening.';
    $('analysis-status').textContent = hasUrgent()
      ? 'Let us look at help you can reach now.'
      : 'You can change these feelings or stop here.';
    updateRecommendation();
    if (needsProtection()) {
      pauseForProtection();
    } else {
      $('result-title').focus({preventScroll:true});
      $('result').scrollIntoView({block:'nearest'});
    }
  }

  $('analyze').addEventListener('click', () => {
    if (voiceState !== 'idle' || disposed) return;
    const input = text.value.trim();
    if (input.length > 1500) {
      $('analysis-status').textContent = 'Please keep this to 1,500 characters for now.'; return;
    }
    if (!input && !quickSelected.size) {
      $('analysis-status').textContent = 'You can write about one thing or choose a feeling first.'; text.focus(); return;
    }
    const chosen = new Set(quickSelected);
    result = analyzeEmotions(input, 'en');
    analyzedText = input;
    selected = new Set(result.emotions.map(item => item.id));
    chosen.forEach(item => selected.add(item));
    if (selected.size > 1) selected.delete('unsure');
    if (!selected.size) selected.add('unsure');
    if (!input) result.summary = 'You chose your feelings. You can change them or stop here.';
    showResult();
  });

  $('confirm-understanding').addEventListener('click', () => {
    if (!result || needsProtection()) return;
    confirmed = true;
    $('understanding-controls').hidden = true;
    $('follow-reply-controls').hidden = false;
    $('confirmation-status').textContent = result.environment?.prompt || 'Thank you for checking. You can skip this next question.';
    $('follow-question').textContent = result.environment?.bullyingSignals
      ? result.question : 'What kind of help would feel useful right now?';
    $('follow-answer').focus({preventScroll:true});
  });
  $('revise').addEventListener('click', () => {
    $('confirmation-status').textContent = 'You can change a feeling above or edit your words.';
    $('emotion-choices').querySelector('button')?.focus();
  });
  function finishFollow(skip) {
    if (!result) return;
    const enteredReply = $('follow-answer').value.trim().slice(0,800);
    // Check a disclosure before a skip discards it; do not include skipped words in a draft.
    const answerResult = enteredReply ? analyzeEmotions(enteredReply, 'en') : null;
    followReply = skip ? '' : enteredReply;
    if (pauseForProtection(answerResult)) return;
    if (!skip && !followReply) {
      $('confirmation-status').textContent = 'You can write a little or skip this question.'; return;
    }
    followDone = true;
    $('follow-reply-controls').hidden = true;
    $('follow-question').textContent = skip ? 'Okay. We can leave that for now.' : 'Your answer stays on this page. You can still edit it.';
    $('confirmation-status').textContent = 'You can talk with Otter or ask someone for help.';
  }
  $('follow-next').addEventListener('click', () => finishFollow(false));
  $('follow-skip').addEventListener('click', () => finishFollow(true));
  $('read-prompt').addEventListener('click', () => {
    if (!result) return;
    // Only a fixed site prompt is spoken. This does not open the microphone or read the user's draft.
    voice.cancel();
    clearSpeech();
    window.MindGuardMascot?.stop?.();
    $('read-prompt').disabled = true;
    $('stop-reading').hidden = false;
    const message = $('follow-question').textContent;
    speech = speakMindGuard(message, reason => {
      $('read-prompt').disabled = false;
      $('stop-reading').hidden = true;
      if (reason === 'unavailable' || reason === 'error') $('confirmation-status').textContent = 'The prompt could not be read aloud. You can still read it here.';
    });
    if (!speech.supported) $('read-prompt').disabled = false;
  });
  $('stop-reading').addEventListener('click', clearSpeech);

  function contactDraft() {
    const parts = ['Hi ' + contact + ', I would like to talk about something that has been bothering me.'];
    if ($('situation').value) parts.push('The situation I want to talk about: ' + $('situation').value + '.');
    if (confirmed && selected.size) {
      const feelings = labels.filter(([id]) => selected.has(id)).map(([,label]) => label);
      parts.push('The feelings I chose: ' + feelings.join(', ') + '.');
    }
    if ($('include-transcript').checked) {
      if (analyzedText) parts.push('My words that I choose to share:\n' + analyzedText);
      if (followReply) parts.push('What I added:\n' + followReply);
    }
    parts.push('Please listen first. Then we can decide what to do together. Before we start, please explain what stays private and when someone else may need to help.');
    $('contact-text').value = parts.join('\n\n');
  }
  document.querySelectorAll('[data-contact]').forEach(button => button.addEventListener('click', () => {
    contact = button.dataset.contact;
    $('include-transcript').checked = false;
    $('contact-card').hidden = false;
    $('contact-title').textContent = 'A message for a ' + contact;
    $('copy-status').textContent = 'Nothing has been sent. You can edit this message.';
    contactDraft();
    $('contact-title').focus({preventScroll:true});
    $('contact-card').scrollIntoView({block:'nearest'});
  }));
  $('include-transcript').addEventListener('change', contactDraft);
  $('copy-contact').addEventListener('click', async () => {
    if (!$('contact-text').value.trim()) { $('copy-status').textContent = 'You can write a little of what you want to say first.'; return; }
    try {
      await navigator.clipboard.writeText($('contact-text').value);
      $('copy-status').textContent = 'Copied. You decide whether to share it and who receives it.';
    } catch {
      $('contact-text').focus(); $('contact-text').select();
      $('copy-status').textContent = 'The browser could not copy automatically. The text is selected. Use your device’s Copy command.';
    }
  });
  $('select-contact').addEventListener('click', () => {
    $('contact-text').focus(); $('contact-text').select();
    $('copy-status').textContent = 'The text is selected. Use your device’s Copy command.';
  });

  $('clear').addEventListener('click', () => {
    window.MindGuardCloud?.clear();
    voice.clear(); clearSpeech(); breathing.stop(); window.MindGuardMusic?.pause();
    protectionState = null;
    $('voice-status').textContent = voice.supported ? '' : 'Speech recognition is not supported in this browser. You can type instead.';
    result = null; analyzedText = ''; confirmed = false; followReply = ''; followDone = false;
    selected = new Set(); quickSelected = new Set();
    renderChoices($('quick-feelings'), quickSelected, invalidate);
    $('result').hidden = true; $('safety-signal').hidden = true; $('contact-card').hidden = true;
    $('contact-text').value = ''; $('follow-answer').value = ''; $('situation').value = '';
    $('include-transcript').checked = false; $('voice-consent').checked = false; $('voice-age').value = '';
    $('support-recommendation').hidden = true;
    $('result-summary').textContent = ''; $('emotion-choices').replaceChildren(); $('safety-message').textContent = '';
    showView('express',false);
    $('analysis-status').textContent = 'This page has been cleared. You can start again.';
    text.focus();
  });

  window.mindguardRequestProtection = () => { protectionState = {destination:'safety',message:'Ordinary chat and practice are paused. Connect with a safe adult or real-world help. This demo cannot assess safety.'}; showView('safety'); };
  window.disposeMindGuard = () => {
    window.MindGuardMascot?.dispose?.();
    window.MindGuardPauseVideo?.dispose?.();
    window.MindGuardPractice?.dispose(); window.MindGuardCompanion?.dispose(); window.MindGuardOtter?.dispose(); window.MindGuardCloud?.dispose();
    disposed = true; window.MindGuardMusic?.dispose(); voice.dispose(); clearSpeech(); breathing.dispose();
    protectionState = null;
    text.value = ''; $('contact-text').value = ''; $('follow-answer').value = '';
    result = null; analyzedText = ''; followReply = ''; selected.clear(); quickSelected.clear();
    $('result-summary').textContent = ''; $('emotion-choices').replaceChildren();
  };
  window.addEventListener('pagehide', () => { voice.dispose(); clearSpeech(); breathing.dispose(); });
  // A bfcache restore must not reuse a disposed microphone controller or old private drafts.
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  showView(location.hash.slice(1) || 'express', false);
})();

