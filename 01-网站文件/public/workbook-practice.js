/* Coursework guidance adapted from the verified MindGuard research workbook.
   Adds optional prompts only; no participant records, storage or network use. */
(() => {
  'use strict';
  function mount() {
    const setup = document.getElementById('sim-setup');
    const invitation = setup?.querySelector('.sim-invitation');
    if (!invitation || document.getElementById('workbook-small-step')) return;

    const guidance = {
      start: {
        goal: 'Try one question about a shared interest. You can change the wording so it sounds like you.',
        alternative: 'You can listen first, leave the sentence as a draft, or ask someone you trust to introduce you. A reply is not something you have to earn.',
        mapping: 'Starting a conversation draws on SC05 (self-introduction) and SC07 (joining classmates’ conversation), with the S02 friendship dialogue as a related example.'
      },
      group: {
        goal: 'Ask what the group is working on, then choose one part you would feel comfortable contributing.',
        alternative: 'You can ask for a clearer role, join with a trusted classmate, or decide not to join. If a group is hurting or threatening you, seek real support instead of practising with them.',
        mapping: 'Joining a group draws on SC07 (joining classmates’ conversation) and SC10 (taking part in group work). The workbook notes that direct evidence for the specific group-work activity is limited.'
      },
      teacher: {
        goal: 'Name one point where you need help and try a specific question. You can ask for a quieter time.',
        alternative: 'You can keep a written draft or ask a trusted person to go with you. If this teacher feels unsafe or cannot help, another safe adult or school support person may be an option.',
        mapping: 'Asking a teacher for help draws on SC24 and the related S01 classroom dialogue. Written or after-class communication is an option; a helpful teacher response is not guaranteed.'
      },
      disagree: {
        goal: 'Say your preference in your own words, then suggest one alternative that respects both people’s boundaries.',
        alternative: 'You can take time to think, say “I would rather not”, or leave the discussion. You do not need to persuade the other person or stay in a threatening situation.',
        mapping: 'Expressing disagreement is a coursework design extension: the workbook has no dedicated disagreement scenario. SC12 (expressing an opinion in a group) offers adjacent guidance.'
      }
    };

    const style = document.createElement('style');
    style.textContent = '.workbook-small-step{margin:0 0 22px;border-left:3px solid #6d8261;overflow-wrap:anywhere}.workbook-small-step h3{font-size:20px;line-height:1.35;margin:0 0 12px}.workbook-small-step p{font-size:16px;line-height:1.6}.workbook-small-step .small{font-size:14px;line-height:1.6}.workbook-evidence{margin:18px 0 22px;overflow-wrap:anywhere}.workbook-evidence summary{font-size:16px;line-height:1.5;cursor:pointer;padding:10px 0}.workbook-evidence p{font-size:14px;line-height:1.6}';
    document.head.append(style);

    const card = document.createElement('aside');
    card.id = 'workbook-small-step';
    card.className = 'card workbook-small-step';
    card.setAttribute('aria-labelledby', 'workbook-small-step-title');
    const title = document.createElement('h3');
    title.id = 'workbook-small-step-title';
    title.textContent = 'A small step you can choose';
    const goal = document.createElement('p');
    goal.id = 'workbook-practice-goal';
    const alternative = document.createElement('p');
    alternative.className = 'small';
    alternative.id = 'workbook-practice-alternative';
    const support = document.createElement('button');
    support.type = 'button';
    support.className = 'text-button';
    support.textContent = 'Explore real-person support instead';
    support.addEventListener('click', () => document.querySelector('.tabs [data-view="support"]')?.click());
    card.append(title, goal, alternative, support);
    invitation.after(card);

    const evidence = document.createElement('details');
    evidence.className = 'workbook-evidence';
    const summary = document.createElement('summary');
    summary.textContent = 'About this coursework activity';
    const mapping = document.createElement('p');
    mapping.id = 'workbook-practice-mapping';
    const source = document.createElement('p');
    source.textContent = 'Source: MindGuard Phase 1 research workbook v1.1, 26 November 2026, worksheet “11三十情境证据” (30-scenario evidence map). The activity adapts research-informed design ideas. AI role-play responses and outcomes have not been clinically validated. The workbook contains fictional examples and review templates, not participant results.';
    const levels = document.createElement('p');
    levels.textContent = 'Practice opens AI chat. You choose whether to start after reading the provider and privacy notice. There is no required progression.';
    evidence.append(summary, mapping, source, levels);
    (setup.querySelector('.sim-consent') || card).after(evidence);

    function update() {
      const selected = setup.querySelector('input[name="sim-scenario"]:checked')?.value || 'start';
      const content = guidance[selected] || guidance.start;
      goal.textContent = content.goal;
      alternative.textContent = content.alternative;
      mapping.textContent = content.mapping;
      card.dataset.scenario = selected;
    }
    setup.addEventListener('change', event => {
      if (event.target?.name === 'sim-scenario') update();
    });
    update();


  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once: true});
  else mount();
})();

