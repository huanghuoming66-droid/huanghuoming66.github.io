// Call start() from the user's consent-gated button handler.
function mountMindGuardVoice({textarea, startButton, stopButton, status, onDraft, onState}) {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const supported = typeof Speech === 'function';
  let current = null;
  let disposed = false;

  function setState(state) {
    startButton.disabled = !supported || state !== 'idle';
    stopButton.disabled = state === 'idle';
    onState?.(state);
  }

  function finish(session, message) {
    if (current !== session) return;
    current = null;
    session.releaseMusic?.();
    clearTimeout(session.timer);
    session.recognition.onstart = null;
    session.recognition.onresult = null;
    session.recognition.onerror = null;
    session.recognition.onend = null;
    textarea.readOnly = session.wasReadOnly;
    setState('idle');
    if (message) status.textContent = message;
  }

  function abortCurrent(message) {
    const session = current;
    if (!session) return;
    finish(session, message);
    try { session.recognition.abort(); } catch { /* Already stopped. */ }
  }

  function stop() {
    const session = current;
    if (!session || session.stopping) return;
    session.stopping = true;
    clearTimeout(session.timer);
    stopButton.disabled = true;
    status.textContent = 'Preparing your transcript…';
    session.timer = setTimeout(() => {
      abortCurrent('Voice input has stopped. Check and edit the text.');
    }, 3000);
    try {
      session.recognition.stop();
    } catch {
      abortCurrent('Voice input has stopped. Check and edit the text.');
    }
  }

  // Consent withdrawal and navigation must discard late results immediately.
  function cancel() {
    abortCurrent('Voice input has stopped. Your existing draft is still here.');
  }

  function start() {
    if (disposed || current) return false;
    if (!supported) {
      status.textContent = 'This browser does not support speech recognition. You can type instead.';
      return false;
    }
    if (window.isSecureContext === false) {
      status.textContent = 'Voice input needs a secure HTTPS page or a local development address. You can type for now.';
      return false;
    }

    let recognition;
    try {
      recognition = new Speech();
      recognition.lang = document.documentElement.lang.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
    } catch {
      status.textContent = 'Voice input could not start. Try again later, or type your message.';
      return false;
    }

    const session = {
      recognition,
      releaseMusic: window.MindGuardMusic?.holdForVoice(),
      base: textarea.value,
      wasReadOnly: textarea.readOnly,
      heard: false,
      stopping: false,
      timer: null,
    };
    current = session;
    textarea.readOnly = true;
    setState('starting');
    status.textContent = 'Requesting microphone access. Look for your browser’s permission prompt.';

    recognition.onstart = () => {
      if (current !== session || disposed || session.stopping) return;
      clearTimeout(session.timer);
      setState('listening');
      status.textContent = 'Listening for up to 60 seconds. Stop when you are ready to edit the text.';
      session.timer = setTimeout(stop, 60000);
    };
    recognition.onresult = event => {
      if (current !== session || disposed) return;
      // The API returns the complete result list for this recording session.
      // Rebuilding it also replaces interim words when final words arrive.
      let spoken = '';
      for (let index = 0; index < event.results.length; index++) {
        spoken += event.results[index][0]?.transcript || '';
      }
      spoken = spoken.trim();
      if (!spoken) return;
      session.heard = true;
      const separator = session.base && !/\s$/.test(session.base) ? '\n' : '';
      textarea.value = session.base + separator + spoken;
      onDraft?.(textarea.value);
    };
    recognition.onerror = event => {
      if (current !== session || disposed) return;
      const messages = {
        'not-allowed': 'Microphone access is off. Allow it in your browser settings, or type instead.',
        'service-not-allowed': 'Your browser’s speech service is unavailable. Try a supported browser, or type instead.',
        'audio-capture': 'The microphone is unavailable. Check whether another app is using it, or type instead.',
        'network': 'Could not connect to the speech service. Your transcript is still here, and you can continue by typing.',
        'no-speech': 'No speech was detected. Try again, or type your message.',
        'language-not-supported': 'This speech service does not support the selected language. You can type instead.',
        'aborted': 'Voice input has stopped. Your transcript is still here.',
      };
      abortCurrent(messages[event.error] || 'Voice input was interrupted. Your transcript is still here.');
    };
    recognition.onend = () => {
      if (current !== session || disposed) return;
      finish(session, session.heard
        ? 'Voice input has finished. Check the text before confirming it.'
        : 'No words were recognized this time. Try again, or type instead.');
    };
    session.timer = setTimeout(() => {
      abortCurrent('The speech service did not start. Try again later, or type your message.');
    }, 12000);
    try {
      recognition.start();
      return true;
    } catch {
      abortCurrent('Voice input could not start. Try again later, or type your message.');
      return false;
    }
  }

  function clear() {
    if (disposed) return;
    abortCurrent();
    textarea.value = '';
    status.textContent = 'Your message has been cleared. You can start again.';
    onDraft?.('');
  }

  function onVisibilityChange() {
    if (document.hidden) abortCurrent('Voice input stopped when you left this page. Check the transcript before continuing.');
  }

  stopButton.addEventListener('click', stop);
  document.addEventListener('visibilitychange', onVisibilityChange);
  setState('idle');
  if (!supported) status.textContent = 'This browser does not support speech recognition. You can type instead.';

  return {
    start,
    stop,
    cancel,
    clear,
    supported,
    dispose() {
      if (disposed) return;
      abortCurrent();
      disposed = true;
      stopButton.removeEventListener('click', stop);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}

let activeMindGuardSpeech = null;

// Invoke only when the user chooses to hear the on-screen response.
function speakMindGuard(text, onEnd) {
  activeMindGuardSpeech?.cancel();
  const synthesis = window.speechSynthesis;
  if (!synthesis || typeof window.SpeechSynthesisUtterance !== 'function' || !text.trim()) {
    onEnd?.('unavailable');
    return {cancel() {}, supported: false};
  }

  const utterance = new window.SpeechSynthesisUtterance(text);
  utterance.lang = document.documentElement.lang.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN';
  utterance.rate = .95;
  const language = utterance.lang.slice(0, 2);
  const voice = synthesis.getVoices().find(item => item.lang.toLowerCase().startsWith(language));
  if (voice) utterance.voice = voice;
  const releaseMusic = window.MindGuardMusic?.holdForVoice();
  let ended = false;
  const handle = {cancel, supported: true};

  function finish(reason) {
    if (ended) return;
    ended = true;
    releaseMusic?.();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    utterance.onend = null;
    utterance.onerror = null;
    if (activeMindGuardSpeech === handle) activeMindGuardSpeech = null;
    onEnd?.(reason);
  }
  function cancel() {
    if (ended) return;
    synthesis.cancel();
    finish('cancelled');
  }
  function onVisibilityChange() {
    if (document.hidden) cancel();
  }

  utterance.onend = () => finish('ended');
  utterance.onerror = () => finish('error');
  document.addEventListener('visibilitychange', onVisibilityChange);
  activeMindGuardSpeech = handle;
  try { synthesis.speak(utterance); }
  catch { finish('error'); }
  return handle;
}
