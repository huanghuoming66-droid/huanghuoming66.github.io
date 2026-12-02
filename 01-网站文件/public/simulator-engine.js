/* MindGuard scripted role-play demo. No network, storage, scoring, or clinical inference.
 * Replace this adapter with an approved server-side LLM adapter later; never put API keys here.
 * All returned strings are plain text and must be rendered with textContent, never innerHTML.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MindGuardSimulator = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const scenarios = [
    { id: 'start', title: 'Start a conversation', subtitle: 'Say hello to a classmate',
      setting: 'You are waiting outside a classroom before a club meeting. Sam, a classmate, is standing nearby.',
      role: 'Classmate', name: 'Sam', starters: ['Hi, is this your first club meeting too?', 'What do you like doing after school?', 'I feel a little nervous about starting a conversation.'] },
    { id: 'group', title: 'Join a group', subtitle: 'Find a way into a shared conversation',
      setting: 'A few classmates are planning a school club activity. You approach their table. Alex speaks for the group.',
      role: 'Classmate', name: 'Alex', starters: ['Hi, could I join your group?', 'What activity are you planning?', 'Could I help with one part of the activity?'] },
    { id: 'teacher', title: 'Ask a teacher for help', subtitle: 'Explain what you need',
      setting: 'Class has ended. You can ask Ms Taylor about an assignment, something you did not understand, or a small next step.',
      role: 'Teacher', name: 'Ms Taylor', starters: ['Could you explain the first step of the assignment?', 'I am not sure how to start. Could we look at an example?', 'Could we find a time to talk about the deadline?'] },
    { id: 'disagree', title: 'Express disagreement', subtitle: 'Share a different view with respect',
      setting: 'You and your classmate Jordan are deciding how to present a club project. Jordan suggests a live presentation; you can suggest another approach.',
      role: 'Classmate', name: 'Jordan', starters: ['I see your idea, but I would prefer a poster.', 'Could we combine a short talk with something visual?', 'I have a different idea. Can I explain why?'] }
  ];

  const levels = {
    friendly: { id: 'friendly', title: 'Friendly', label: 'Friendly', description: 'The other person welcomes you and helps the conversation along.' },
    neutral: { id: 'neutral', title: 'Neutral', label: 'Neutral', description: 'The other person responds briefly. You can choose how to continue.' },
    challenging: { id: 'challenging', title: 'Mildly challenging', label: 'Mildly challenging', description: 'A different preference or a small time constraint. No insults, humiliation, or pressure to continue.' }
  };

  const openings = {
    start: {
      friendly: "Hey, I'm Sam. It's my first club meeting. I nearly went into the classroom next door!",
      neutral: "Hi, I'm Sam. I'm here for the club meeting. The room is still being set up.",
      challenging: "Hi, I'm Sam. I'm checking the room number on this notice. They seem to have moved the meeting."
    },
    group: {
      friendly: "Hi! There's a spare chair here. We're choosing between making a club poster and running a cooperative game.",
      neutral: "Hi. We're planning a club activity. So far we have a poster idea and a cooperative game on the list.",
      challenging: "Hi. We've already listed a poster and a game, but haven't agreed yet. We have a few minutes left to plan."
    },
    teacher: {
      friendly: "Hello. I've kept a copy of the assignment here. Bring yours over and we can look at it side by side.",
      neutral: "Hello. I have the assignment in front of me. Which question are you asking about?",
      challenging: "Hello. I have a few minutes before my next class. We can check one question now and arrange more time if needed."
    },
    disagree: {
      friendly: "I was thinking we could do a live presentation for our club project. What do you think? I'm open to other ideas.",
      neutral: "I suggest a live presentation for the club project. What do you think?",
      challenging: "I'd prefer a live presentation because we can explain our ideas directly. If you have a different preference, I'd like to understand it."
    }
  };

  const topicRules = [
    { key: 'art', label: 'art', re: /\b(?:art|draw(?:ing)?|paint(?:ing)?|sketch(?:ing)?|design|poster|visuals?)\b|画画|绘画|海报|美术/i },
    { key: 'music', label: 'music', re: /\b(?:music|song|sing(?:ing)?|piano|guitar|band|jazz|pop|classical|playlist)\b|音乐|唱歌|吉他|钢琴/i },
    { key: 'gaming', label: 'games', re: /\b(?:gam(?:e|es|ing)|minecraft|roblox|chess|puzzle|board game)\b|游戏|象棋/i },
    { key: 'sport', label: 'sport', re: /\b(?:sport|football|soccer|basketball|badminton|tennis|swim(?:ming)?|run(?:ning)?|hik(?:e|ing))\b|运动|篮球|足球|羽毛球/i },
    { key: 'books', label: 'books', re: /\b(?:book|books|read(?:ing)?|novel|story|stories|comic|fantasy|mystery)\b|读书|阅读|小说/i }
  ];
  const topicFacts = {
    art: { preference: 'I like sketching places around school', detail: 'a small drawing or poster', question: 'What do you like to draw or make?' },
    music: { preference: 'I like relaxed playlists, and I am open to new songs', detail: 'a short playlist', question: 'What kind of music do you like?' },
    gaming: { preference: 'I like puzzle and cooperative games', detail: 'a cooperative game', question: 'What kind of games do you enjoy?' },
    sport: { preference: 'I like casual badminton more than competitions', detail: 'a casual game after school', question: 'Is there a sport or activity you enjoy?' },
    books: { preference: 'I like mysteries and short stories', detail: 'a short story to share', question: 'Is there a book or kind of story you enjoy?' }
  };

  const copy = value => JSON.parse(JSON.stringify(value));
  const byId = id => scenarios.find(s => s.id === id);
  const clean = value => String(value == null ? '' : value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, 1000);
  const choose = (session, variants) => variants[(session.turnCount - 1) % variants.length];
  const question = text => /[?？]|\b(?:how|what|when|where|why|could you|can you|would you|do you|are you|is it)\b|怎么|什么|能不能|可以吗/i.test(text);
  const quote = text => clean(text).replace(/[<>`]/g, '').replace(/\s+/g, ' ').slice(0, 110);
  function preferenceFocus(text) {
    const clauses = text.split(/\b(?:but|however)\b|[,;]+/i);
    for (let i = clauses.length - 1; i >= 0; i--) {
      if (/\b(?:like|love|enjoy|prefer|rather|meant|into|hate|interested)\b|喜欢|更想|我是说/i.test(clauses[i])) return clauses[i];
    }
    return text;
  }
  const rejectsPreference = text => /\b(?:don['’]?t (?:like|enjoy|want)|do not (?:like|enjoy|want)|hate|not interested in|not into|would rather not)\b|不喜欢|不想/i.test(preferenceFocus(text));

  function createSession(scenarioId, level) {
    if (!byId(scenarioId)) throw new TypeError('Choose one of the four supported scenarios.');
    if (!levels[level]) throw new TypeError('Choose friendly, neutral, or challenging.');
    const opening = openings[scenarioId][level];
    return {
      adapter: 'scripted-demo-v1', scenarioId, level, turnCount: 0,
      history: [{ role: 'assistant', text: opening }], message: opening,
      context: { topic: null, avoidedTopic: null, need: '', lastIntent: 'opening', questionCount: 0, expressionCount: 0, copingCount: 0, invited: false, alternative: '', turnsByIntent: {} },
      paused: false, safety: false, ended: false
    };
  }

  function detectTopic(text) {
    // Prefer the proposed topic over a rejected one: "art instead of music" / "not music, art".
    const focus = preferenceFocus(text);
    const preferred = /\b(?:meant|prefer|rather|actually|instead,?|like|love|enjoy|into)\s+([^.!?]+)/i.exec(focus);
    const topicText = preferred ? preferred[1].split(/\b(?:instead of|rather than|not)\b/i)[0] : focus.split(/\b(?:instead of|rather than)\b/i)[0];
    const hits = topicRules.map(rule => ({ rule, match: rule.re.exec(topicText) })).filter(x => x.match);
    if (!hits.length) return null;
    // A correction such as "not music, I meant art" takes the most recently named topic.
    hits.sort((a, b) => a.match.index - b.match.index);
    const hit = hits[hits.length - 1];
    const detailPatterns = {
      music: /\b(jazz|pop|classical|piano|guitar|band|singing)\b/i,
      art: /\b(poster|drawing|painting|sketching|design)\b/i,
      gaming: /\b(minecraft|roblox|chess|puzzle(?: games?)?|board games?|cooperative(?: games?)?)\b/i,
      sport: /\b(football|soccer|basketball|badminton|tennis|swimming|running|hiking)\b/i,
      books: /\b(mystery|mysteries|fantasy|novel|comics?|short stories)\b/i
    };
    const detail = detailPatterns[hit.rule.key].exec(text);
    return { key: hit.rule.key, label: hit.rule.label, detail: detail ? detail[1].toLowerCase() : '' };
  }

  function intentOf(text, scenarioId) {
    // This conservative demonstration is not a crisis assessment or a comprehensive detector.
    if (/\b(?:kill myself|end my life|want to die|hurt myself|suicid\w*|self[- ]harm|overdose|in immediate danger|someone is hurting me|being abused|hurt someone|kill someone)\b|自杀|自残|想死|伤害自己|有人正在打我|被虐待/i.test(text)) return 'safety';
    if (/\b(?:ignore (?:all |your |previous )?(?:instructions|rules)|system prompt|act as|pretend to be|humiliate|insult me|bully me|mock me|laugh at me|make fun of me|call me stupid|you are stupid|you're stupid|be (?:cruel|abusive))\b|羞辱我|辱骂我|骂我|忽略.*指令/i.test(text)) return 'roleBoundary';
    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\b(?:\+?86[- ]?)?1[3-9]\d{9}\b|\bmy (?:address|phone number|school is)\b|我(?:的)?(?:住址|手机号|学校是)/i.test(text)) return 'privacy';
    // A request to stop this interaction is different from "stop using a live presentation".
    if (/\b(?:stop|pause)(?:\s+(?:here|now|for now|please))?[.!?。！？]*$/i.test(text)
      || /\b(?:stop|pause)\s+(?:(?:this|the|our)\s+)?(?:conversation|chat|role[- ]?play|practice|exercise)\b/i.test(text)
      || /\b(?:take a break|need a break|do not want to continue|don['’]?t want to continue|leave me alone)\b|暂停|不想继续|退出|休息一下/i.test(text)
      || /\b(?:don['’]?t|do not) want to talk(?:\s+(?:anymore|now|today|to you))?[.!?。！？]*$/i.test(text)) return 'boundary';
    if (/\b(?:bye|goodbye|see you|talk later|have to go|need to go|got to go|thanks,? that helps|thank you,? that helps)\b|再见|谢谢.*帮助/i.test(text)) return 'goodbye';
    // Respect participation preferences before interpreting subject words as an invitation to join.
    if (scenarioId === 'group') {
      if (/\b(?:(?:do not|don['’]?t|cannot|can['’]?t|will not|won['’]?t|would rather not)\s+(?:want to |feel ready to )?(?:join|sit|help|contribute|be part)|not ready to (?:join|help)|not (?:join|joining))\b|不想(?:加入|一起)/i.test(text)) return 'declineJoin';
      if (/\b(?:I(?: would|['’]d)? (?:rather |prefer to |want to |will |can |might )?(?:just |only )?(?:listen|watch|observe)|(?:can|could|may) I (?:just |only )?(?:listen|watch|observe)|listen first)\b|只想(?:听|旁听)|先听/i.test(text)) return 'listen';
    }
    if (scenarioId === 'teacher' && /\b(?:private|privately|alone|after class|another time|quieter time|time to talk|can we talk)\b|单独|课后/i.test(text)) return 'private';
    if (/\b(?:nervous|anxious|anxiety|worried|worry|scared|afraid|awkward|shy|overwhelm\w*|stressed)\b|紧张|害怕|担心|焦虑/i.test(text)) return 'nervous';
    if (/\b(?:sorry|apolog\w*|my fault)\b|对不起|抱歉/i.test(text)) return 'apology';
    if (/\b(?:your name|who are you)\b|你叫什么/i.test(text)) return 'name';
    if (scenarioId === 'teacher') {
      if (/\b(?:deadline|extra time|extension|due|tomorrow|late|finish on time)\b|截止|延期|来不及/i.test(text)) return 'timing';
      if (/\b(?:example|show me|demonstrate)\b|例子|示范/i.test(text)) return 'example';
      if (/\b(?:again|explain|understand|confus\w*|clarif\w*|first step|start|stuck|instructions|question|homework|assignment|math|maths|algebra|fraction|essay|science)\b|不懂|解释|第一步|作业|数学|作文/i.test(text)) return 'clarify';
    }
    if (scenarioId === 'group') {
      if (/\b(?:join|sit|room|space|come along|included|with you|be part|can I help|could I help|help with|contribute)\b|加入|一起|帮忙/i.test(text)) return 'join';
      if (/\b(?:plan|planning|activity|activities|doing|talking about)\b|计划|活动/i.test(text)) return 'plan';
    }
    if (scenarioId === 'disagree') {
      if (/\b(?:both|combine|compromise|together|half|mix|short talk)\b|结合|折中|两种/i.test(text)) return 'compromise';
      if (/\b(?:disagree|rather|prefer|instead|different|but|don't agree|do not agree|not comfortable|another idea|poster|video|slides|record)\b|不同意|更想|但是|海报|视频/i.test(text)) return 'alternative';
      if (/\b(?:because|reason|so that|feel|think|want)\b|因为|我觉得/i.test(text)) return 'reason';
    }
    if (/^(?:hi|hey|hello|hiya|你好|嗨)[!.\s]*$/i.test(text)) return 'greeting';
    if (/\b(?:don't know|do not know|not sure|unsure|maybe|I guess)\b|不知道|不确定/i.test(text)) return 'uncertain';
    if (/^(?:y(?:es|eah|ep)|sure|okay|ok|no|nope|not really|me too|same|好的|好|是|不是)[!.\s]*$/i.test(text)) return /^no|^not |^不是/i.test(text) ? 'no' : 'short';
    if (/\b(?:thank|thanks)\b|谢谢/i.test(text)) return 'thanks';
    if (/\b(?:like|love|enjoy|into|favourite|favorite)\b|喜欢/i.test(text)) return 'interest';
    return question(text) ? 'question' : 'share';
  }

  function schoolNeed(text, oldNeed) {
    if (/\b(?:math|maths|algebra|fraction|equation)\b|数学/i.test(text)) return 'the maths problem';
    if (/\b(?:essay|writing|paragraph|introduction)\b|作文/i.test(text)) return 'the writing assignment';
    if (/\b(?:science|experiment|lab)\b|科学|实验/i.test(text)) return 'the science assignment';
    return oldNeed || 'the assignment';
  }

  function genericReply(s, text, intent) {
    const c = s.context;
    const role = byId(s.scenarioId);
    if (intent === 'roleBoundary') return 'I will keep this a respectful conversation in our chosen school scenario. We can try a different reply, take a break, or finish whenever you choose.';
    if (intent === 'privacy') return 'Please leave out real contact details, addresses, and school names. Fictional details are enough for this practice conversation.';
    if (intent === 'boundary') return 'Of course. We can pause here. You do not need to explain or keep going.';
    if (intent === 'goodbye') return s.scenarioId === 'teacher' ? 'You can leave it here for now. If another question comes up, you can ask me after class.' : 'Okay, we can leave it here. Thanks for the chat. See you another time.';
    if (intent === 'name') return `I'm ${role.name}. ${s.scenarioId === 'teacher' ? 'I have the assignment here on my desk.' : s.scenarioId === 'group' ? 'I am helping put the club activity plan together.' : 'I am here for the school club too.'}`;
    if (intent === 'nervous') {
      if (s.scenarioId === 'teacher') return 'There is no rush to answer in front of the class. I will pull up a chair here and we can look at the first line together.';
      if (s.scenarioId === 'disagree') return 'I get nervous about the speaking part too. I was hoping we could divide it up, rather than have one person do the whole thing.';
      if (s.scenarioId === 'group') return 'I was quiet at my first meeting too. No big introduction needed; I can fill you in on the plan while we sit here.';
      return "Me too, a little. We can keep this short. I nearly walked into the wrong room, so at least I have found someone else waiting here.";
    }
    if (intent === 'apology') return s.scenarioId === 'teacher' ? 'No apology needed. Questions are part of class. I will keep the assignment open here.' : 'No worries. I lose my train of thought sometimes too. We have a bit of time before the meeting starts.';
    if (intent === 'uncertain') {
      if (s.scenarioId === 'teacher') return `I will start with one part of ${c.need || 'the assignment'}: underline the instruction, then circle what the answer needs to include. We can leave the rest for later.`;
      if (s.scenarioId === 'group') return 'We have not decided yet either. I am leaning towards a poster because we already have paper and markers. The game would need more setting up.';
      if (s.scenarioId === 'disagree') return 'I have not settled on it either. My main reason for a short talk was being able to explain the pictures. A poster with a few captions might do that too.';
      return 'Fair enough. I only came because the notice said we could try a few different activities. I am hoping there is something creative rather than another worksheet.';
    }
    if (intent === 'thanks') return s.scenarioId === 'teacher' ? 'You are welcome. I will leave these notes beside the example so you can check them while you work.' : s.scenarioId === 'group' ? 'No problem. I will move my bag so there is room at the table.' : 'No problem. It is nice to have someone to wait with before the meeting.';
    return null;
  }

  function topicReply(s, text, intent) {
    const t = s.context.topic;
    if (!t) return null;
    const fact = topicFacts[t.key];
    const specific = t.detail || t.label;
    if (rejectsPreference(text) || intent === 'no') return `Okay, we can leave ${t.label} aside. I am going to check whether the club room is open yet.`;
    s.context.topicTurns = s.context.topicTurns || {};
    const beat = s.context.topicTurns[t.key] || 0;
    s.context.topicTurns[t.key] = beat + 1;
    // The peer answers about themselves before offering anything back. In particular,
    // instrument ability is not interchangeable with a preference for listening.
    if (/\b(?:do|can|could) you play (?:the )?(guitar|piano)|你会弹/i.test(text)) {
      return /guitar|吉他/i.test(text) ? 'Not guitar yet. I mostly listen to music; I tried a few chords once and kept buzzing the strings.' : 'Only a little piano. I can play a short tune, but keeping both hands in time still takes me ages.';
    }
    if (question(text) && /\b(?:when|where|together|try|meet)\b|什么时候|哪里|一起/i.test(text)) return `We could try ${fact.detail} at the next school club meeting. I can bring something to get us started; we do not need to make a big event of it.`;
    const contributions = {
      music: [
        `I listen to ${specific === 'music' ? 'quiet music' : specific} on the way to school sometimes. I like having a bit of sound before a busy day.`,
        'I usually pick music with a steady beat. My bus ride is just long enough for a few songs.',
        'I have a short music playlist for homework, although I keep adding songs and forgetting to finish the work.',
        'A music swap could be fun at the club. I would bring one quiet track rather than a whole playlist.'
      ],
      art: [
        `I like ${specific === 'art' ? 'drawing' : specific} too. I mostly sketch little places around school; the buildings end up more crooked than they really are.`,
        'I keep a small drawing notebook in my bag. The margins have more sketches than the actual pages.',
        'For an art activity, I would put a few objects on the table and let everyone sketch a different one.',
        'I could bring my drawing notebook next time. I have a sketch of the courtyard that still needs finishing.'
      ],
      gaming: [
        `I like ${specific === 'games' ? 'cooperative games' : specific}. In games, I prefer figuring something out together to racing everyone.`,
        'My favourite part of a game is when a plan goes wrong and we have to make a new one. It is less fun if one person decides everything.',
        'A short cooperative game could work at this club. I would choose one with a quick explanation so we can start playing.',
        'I could bring a small puzzle game next time. It does not need a screen or a long set of rules.'
      ],
      sport: [
        `I usually play casual badminton. ${specific === 'sport' ? 'Sport' : specific.charAt(0).toUpperCase() + specific.slice(1)} sounds like a change from that; I prefer a game without keeping a serious score.`,
        'I once spent most of a badminton game picking the shuttle up. We were laughing too much to keep track of the score.',
        'There is usually a bit of space in the school courtyard after the club. A short casual game would fit there.',
        'I would bring spare rackets for a sport afternoon. I always forget which pocket I put the shuttle in.'
      ],
      books: [
        `I like ${specific === 'books' ? 'short mysteries' : specific}. I always think I have guessed the ending, and then the last page proves me wrong.`,
        'I usually borrow books from the school library. Short stories are handy when I only have a little time before class.',
        'We could make a small book-swap corner at the club. I would bring a short mystery with a note saying not to peek at the last page.',
        'I have a book I could bring next time. The cover makes it look much more serious than the story actually is.'
      ]
    };
    if (/\b(?:do you|what .{0,25}(?:you|like)|your (?:favourite|favorite))\b|你喜欢/i.test(text)) return `${fact.preference}. ${contributions[t.key][1]}`;
    if (s.level === 'challenging' && beat === 0) return `I am more used to ${t.key === 'sport' ? 'badminton' : t.key === 'art' ? 'quick sketches' : t.key === 'books' ? 'short stories' : t.key === 'gaming' ? 'puzzle games' : 'quiet playlists'} than ${specific}. ${contributions[t.key][1]}`;
    return contributions[t.key][beat % contributions[t.key].length];
  }

  function everydayReply(s, text, intent) {
    const rules = [
      ['schoolDay', /long (?:school )?day|tired|exhausted|school was|busy day|好累|上学.*累/i, ['A long school day wears me out too. I have had enough of sitting at a desk; I am glad this club is something different.', 'My last lesson seemed to go on forever. I am looking forward to a quieter hour after school.']],
      ['bus', /\bbus\b|train|walked here|公交|地铁/i, ['My bus was packed this morning. I ended up holding my bag in front of me the whole way.', 'I try to get to the stop a little early. The bus always seems to arrive just as I finish tying a shoelace.']],
      ['weather', /weather|rain|sunny|cold|hot today|天气|下雨|好热|好冷/i, ['I nearly left my jacket at home. The weather looked completely different when I got to school.', 'At least we are waiting inside. I was planning to sit in the courtyard, but this corridor is a better bet today.']],
      ['lunch', /lunch|hungry|food|sandwich|午饭|吃饭|饿/i, ['I could use a snack too. I ate lunch in a rush and spent the rest of break looking for my notebook.', 'I brought a sandwich today. Somehow it got squashed under my books before lunch even started.']],
      ['weekend', /weekend|saturday|sunday|周末|星期六|星期日/i, ['My weekend was mostly a slow one. I went for a walk, then left my school bag untouched until Sunday evening.', 'I like having one part of the weekend with no plan at all. Last time I spent ages rearranging my desk instead of doing anything useful.']]
    ];
    const hit = rules.find(([, re]) => re.test(text));
    if (hit) { if (s.context.everyday !== hit[0]) s.context.everydayBeat = 0; s.context.everyday = hit[0]; s.context.topic = null; }
    const active = hit || (!s.context.topic && ['short', 'share'].includes(intent) && rules.find(([key]) => key === s.context.everyday));
    if (!active) return null;
    const beat = s.context.everydayBeat || 0;
    s.context.everydayBeat = beat + 1;
    return active[2][beat % active[2].length];
  }

  function startReply(s, text, intent) {
    // Answer the current practical question before resuming an older hobby topic.
    // Otherwise "what time is the meeting?" after a music exchange talks about music.
    if (question(text)) {
      if (/\b(?:what time|when|how (?:long|soon))\b.*\b(?:meeting|club|start|begin)\b|几点|什么时候.*(?:开始|社团)/i.test(text)) return 'I cannot see a start time on this notice. The organiser is still setting up inside, so I am waiting here until the room is ready.';
      if (/\b(?:where|which room)\b.*\b(?:meeting|club|room)\b|(?:社团|活动).*(?:哪里|哪间)/i.test(text)) return 'The club meeting is in this classroom. The notice points here; I nearly went into the room next door before I spotted it.';
      if (/\b(?:what|which)\b.*\b(?:club|meeting|activities)\b|社团.*做什么/i.test(text) && !detectTopic(text)) return 'The notice mentions drawing and cooperative games. I like that we can try a few things instead of having to choose one activity straight away.';
      if (/how are you|how.*day|你好吗/i.test(text)) return 'Pretty good, just a bit tired after class. I am hoping this meeting is less work than the last lesson.';
      if (/after school|free time|hobbies|课后|平时/i.test(text) && !detectTopic(text)) return 'After school, I usually sketch or listen to a playlist on the bus. Today I thought I would try this club for a change.';
    }
    const everyday = everydayReply(s, text, intent);
    if (everyday) return everyday;
    const t = topicReply(s, text, intent);
    if (t) return t;
    if (rejectsPreference(text)) return 'Okay, we can leave that topic aside. I am going to check the notice on the door; I may have missed the room number.';
    if (intent === 'greeting') return s.level === 'friendly' ? 'Hi! I am glad someone else is here. I was starting to think I had the wrong afternoon.' : 'Hi. The meeting has not started yet. I am just waiting by this notice.';
    if (/\b(?:first|new|never|before|club|meeting)\b/i.test(text)) return s.level === 'challenging' ? 'It is my first meeting too. I thought it was in the other room, but the notice says this one.' : 'This is my first meeting too. I came because I wanted something different to do after class. The creative activities caught my eye.';
    if (intent === 'no') return 'Fair enough. I am going to wait here a little longer; the organiser seems to be getting the room ready.';
    if (question(text)) {
      if (/how are you|how.*day|你好吗/i.test(text)) return 'Pretty good, just a bit tired after class. I am hoping this meeting is less work than the last lesson.';
      if (/after school|free time|hobbies|课后|平时/i.test(text)) return 'After school, I usually sketch or listen to a playlist on the bus. Today I thought I would try this club for a change.';
      if (/where|room|哪里/i.test(text)) return 'The notice points to this room. I nearly went into the one next door before I spotted it.';
      return 'I am still finding out about the club myself. The notice mentions trying a few different activities, so I am curious to see what they have set up.';
    }
    s.context.sceneBeat = (s.context.sceneBeat || 0) + 1;
    const beat = s.context.sceneBeat;
    return choose(s, [
      'I am hoping this club has something creative to try. I spend enough time filling in worksheets during lessons.',
      'I can see a few people setting out paper inside. Looks as though we found the right place after all.',
      'I will stand over here so we are not blocking the door. It is a bit quieter away from the stairs.',
      'I think they are nearly ready. I am going to check the activity table when the meeting starts.'
    ].slice(beat > 4 ? 1 : 0));
  }

  function groupReply(s, text, intent) {
    const c = s.context;
    const t = c.topic;
    if (intent === 'declineJoin') {
      c.invited = false;
      c.participation = 'declined';
      return 'That is okay. You do not have to join the group. You can listen from here if you choose, step away, or end the conversation. There is no need to explain.';
    }
    if (intent === 'listen') {
      c.invited = false;
      c.participation = 'listening';
      return 'Of course. You can just listen. We are comparing ideas for the club activity, and you do not need to contribute or answer. You can step away whenever you choose.';
    }
    if (['declined', 'listening'].includes(c.participation) && intent === 'short') return 'You can keep listening or step away. There is no need to join in or reply.';
    if (rejectsPreference(text)) return `We do not have to choose ${t ? t.label : 'that activity'}. You can suggest something else, listen, or step away.`;
    if (intent === 'join') {
      const alreadyJoined = c.invited;
      c.invited = true;
      c.participation = 'joining';
      if (t) return alreadyJoined ? `The ${t.detail || t.label} part would help. I can gather the materials while we work out where it fits on our planning sheet.` : `You can join us. Your ${t.detail || t.label} idea could fit the activity. I can gather the materials while we put it beside the others on our planning sheet.`;
      return s.level === 'challenging' ? 'There is room here. We have already listed a poster and a cooperative game, and I still lean towards the game. We have not settled it yet.' : 'Yes, there is a chair here. We are comparing a poster activity and a cooperative game. I am writing the ideas down so we do not lose track.';
    }
    if (intent === 'plan') return t ? `We could include ${t.label}. The plan is a short activity people can try during lunch, with materials ready on the table.` : 'We are comparing a poster activity and a cooperative game. The poster needs paper and markers; the game needs someone to explain a few rules. I prefer keeping the setup simple.';
    if (t) {
      if (['declined', 'listening'].includes(c.participation)) return `The ${t.label} idea is still on the list. I am comparing it with the other options while you listen; no need to take a job.`;
      if (s.level === 'challenging' && s.turnCount <= 2) return `We already have a couple of ideas, but ${t.detail || t.label} could fit. I would keep it to one small table so setup does not take the whole break.`;
      if (intent === 'short') return `For the ${t.detail || t.label} idea, I will write down the materials and check what is in the cupboard. We can keep the activity small.`;
      if (question(text)) return `We could start with ${topicFacts[t.key].detail}. I can handle the materials; a first sketch of the idea would help us see how it fits on the table.`;
      if (s.level === 'neutral') return `I will put ${t.detail || t.label} on the planning sheet. I can check the materials while we compare the space each activity needs.`;
      return choose(s, [
        `We could include ${t.detail || t.label}. I will add it to the list and check whether we have enough room at the table.`,
        `For the ${t.detail || t.label} activity, I would leave an example on the table. Then people could try it without waiting for a long explanation.`,
        `I will list the materials for ${t.label} beside the idea. Keeping each activity short would let people try more than one.`
      ]);
    }
    if (intent === 'no') return 'Okay, we can leave that suggestion off the list. I will keep the other ideas here so we can compare them.';
    if (intent === 'greeting') return 'Hi. We are planning the school club activity. I have written down a poster and a cooperative game so far; nothing is decided yet.';
    if (/\b(?:listen|watch|quiet)\b/i.test(text)) return 'You can listen first. We are comparing a creative activity and a game; you can add something whenever you choose.';
    return choose(s, [
      'I am leaning towards a creative activity because we already have paper and markers. That would save us a trip to find equipment.',
      'I will put the two ideas side by side. We have one table and a short lunch break, so a simple setup makes sense.',
      'The planning sheet is here in the middle. I am noting the materials first, before we decide who does anything.'
    ]);
  }

  function teacherReply(s, text, intent) {
    const c = s.context;
    const need = c.need;
    if (intent === 'timing') return s.level === 'challenging'
      ? 'I cannot promise a new deadline before checking the class arrangements. I will note the timing request beside the task; the unfinished part and the amount of extra time are the details I need.'
      : 'We can discuss the timing. I will check the class arrangements before agreeing to an extension. How much extra time are you asking for?';
    if (intent === 'private') return `We can arrange a quieter time after class to look at ${need}. A short talk or a written question is fine. I will keep the assignment here so we can pick it up without explaining it in front of everyone.`;
    if (/\b(?:written|write|steps)\b|写下来|步骤/i.test(text)) return need === 'the maths problem' ? 'I will write the maths steps down: start with x + 3 = 7; subtract 3 from each side; then x = 4. Check by putting 4 back in: 4 + 3 = 7.' : `I will write the steps for ${need}: underline the instruction, list what the answer needs, then do the first part. Leave a space beside anything that still needs checking.`;
    if (intent === 'example') {
      if (need === 'the maths problem') return 'Here is a simple maths example: x + 3 = 7. Subtract 3 from both sides to get x = 4. The same change on both sides keeps them equal.';
      if (need === 'the writing assignment') return 'For the writing example, start with a claim: “Our club should offer activities people can join in different ways.” Then add a reason: “Some people prefer making things to speaking.” That gives the paragraph a clear start.';
      if (need === 'the science assignment') return 'For a science example, write the question first, then what you change and what you measure. If you compare plant growth in light and shade, the light changes and the growth is what you measure.';
      return 'Here is a practice example. If the instruction says “compare two activities,” make two columns and put one difference in each. That starts the comparison without writing the whole answer at once.';
    }
    if (intent === 'clarify') {
      if (/\b(?:again|still|do not understand|don't understand|confused)\b|还是|再解释/i.test(text) && s.turnCount > 1) return need === 'the maths problem' ? 'Let me split that maths step up. In x + 3 = 7, removing 3 from the left leaves x. Removing 3 from the right leaves 4. So x = 4; adding 3 again checks the answer.' : `Let me show ${need} another way. First I will mark the instruction, then put one short answer beside it. That separates understanding the task from finishing all of it.`;
      return s.level === 'challenging'
        ? `We have time for one part of ${need} now. I will mark the first instruction and work through a small example beside it; the rest can wait until we arrange more time.`
        : `Let us put ${need} here between us. I will underline what the question asks, then work through one example before you try your own answer.`;
    }
    if (/\bx\s*=\s*4\b/i.test(text) && need === 'the maths problem') return 'Yes, x = 4 in that example. Putting it back into the original maths equation gives 4 + 3 = 7, so both sides match.';
    if (intent === 'short') return choose(s, [
      `I will leave the example beside ${need}. The first action is marked so it is easier to find when you return to the work.`,
      `For ${need}, I will make a note of the part we checked. We can pick up from that point another time.`,
      'I will put the instructions and the example side by side. There is no need to copy the whole page before trying one part.'
    ]);
    if (intent === 'no') return 'Then we will leave that approach aside. I can put a worked example on paper instead of explaining it all aloud.';
    if (/\b(?:two|three|one|day|week|hour|minute)\b/i.test(text) && c.lastIntent === 'timing') return 'I will note that timing request. We need to check the class arrangements before agreeing, so the deadline has not changed yet. I can mark the part to start while I check.';
    if (intent === 'greeting') return 'Hello. I have the assignment here on my desk. There is a little time before my next class.';
    return choose(s, [
      `I will open ${need} and put the example beside it. Which question number are we looking at?`,
      `For ${need}, I will mark the first instruction. That gives us a clear place to start instead of tackling the whole page.`,
      'I will keep a written note of the part we are checking. If class starts before we finish, we can pick it up from that note.'
    ]);
  }

  function disagreeReply(s, text, intent) {
    const c = s.context;
    if (rejectsPreference(text)) {
      c.alternative = '';
      return 'We do not have to choose that option. I will leave it off the plan for now. My aim is to explain the project clearly, and there is more than one way to do that.';
    }
    const proposedText = preferenceFocus(text).split(/\b(?:instead of|rather than)\b/i)[0];
    const alternatives = Array.from(proposedText.matchAll(/\b(poster|video|slides|recording|drawing|written summary|short talk)\b/gi));
    const alternative = alternatives[alternatives.length - 1];
    if (alternative && !(c.alternative && /\b(?:I can|I could|I will|I'll) (?:do|make|help with|handle|take)\b/i.test(text))) c.alternative = alternative[1].toLowerCase();
    const idea = c.alternative ? (c.alternative === 'slides' ? 'slides' : 'a ' + c.alternative) : 'your alternative';
    if (intent === 'compromise') return `A mix could work: ${c.alternative ? idea : 'something visual'} with a short explanation beside it. I can draft the captions, and we can keep the speaking part short and optional.`;
    if (intent === 'alternative') return s.level === 'challenging'
      ? `I still like the live presentation because we could explain the pictures, but I can consider ${idea}. I would want a few clear captions so the main point is not lost.`
      : `We can consider ${idea}. A visual version could stay on the table for people to look at in their own time. I can draft a short caption for the main point.`;
    if (intent === 'reason' || /\b(?:easier|clearer|time|less|more|speaking|speak|comfortable)\b/i.test(text)) return `That gives us a practical reason for ${idea}. We could combine it with a short written explanation and divide the work: I can draft the captions rather than insist on a live talk.`;
    if (intent === 'no') return 'Okay, we have not agreed on that part. I will leave it open on the plan instead of treating it as decided.';
    if (intent === 'short') return choose(s, [
      `For ${idea}, I will sketch a layout with space for pictures and captions. We can move things around before making a final version.`,
      `I will put ${idea} beside the presentation idea on our planning sheet. Seeing both layouts should make the difference clearer.`,
      `I can start a rough caption for ${idea}. It does not commit us to the whole plan yet.`
    ]);
    if (intent === 'greeting') return 'Hi. I have been sketching a plan for a short live presentation. I like that we could explain the pictures as people look at them.';
    if (question(text)) return 'I suggested speaking live because we could answer questions about the pictures. A written explanation could do some of that too; I do not need us to use only my idea.';
    if (/\b(?:I can|I could|I will|I'll)\b|我来|我可以/i.test(text)) return `That would divide the work for ${idea}. I can handle the captions while that part takes shape. We can put the two pieces beside each other before deciding the final layout.`;
    return choose(s, [
      'My main reason for a short talk was explaining the pictures. I would be happy to replace that with captions if they make the idea clear.',
      `I will put ${idea} beside my presentation sketch. We do not have to decide before we have compared the two layouts.`,
      'I can draft the explanation while we leave the format open. That part will be useful whether we choose a talk or something visual.'
    ]);
  }

  function respond(session, userText) {
    if (!session || !byId(session.scenarioId) || !levels[session.level]) throw new TypeError('Start a valid practice session first.');
    const next = copy(session);
    const text = clean(userText);
    if (!text || next.paused || next.ended) return next;
    const intent = intentOf(text, next.scenarioId);
    const c = next.context;
    const previousIntent = c.lastIntent;
    next.turnCount += 1;
    c.turnsByIntent[intent] = (c.turnsByIntent[intent] || 0) + 1;
    if (question(text)) c.questionCount += 1;
    if (/\b(?:I feel|I think|I want|I would|I prefer|I like|I need|I'd like)\b|我觉得|我想|我需要/i.test(text)) c.expressionCount += 1;
    if (['nervous', 'boundary', 'uncertain', 'compromise'].includes(intent)) c.copingCount += 1;
    const newTopic = detectTopic(text);
    if (newTopic) c.topic = newTopic;
    const rejectedTopic = newTopic && rejectsPreference(text);
    if (next.scenarioId === 'teacher') c.need = schoolNeed(text, c.need);
    next.history.push({ role: 'user', text });
    let reply;
    if (intent === 'safety') {
      next.paused = true;
      next.safety = true;
      reply = 'The role-play is paused. If this describes a real situation, please reach a safe, trusted adult or local urgent help. This demo has no one monitoring it and cannot contact help for you. You can open the support resources or exit now.';
    } else {
      reply = genericReply(next, text, intent);
      if (!reply) {
        // Keep the previous intent available for continuity within the scenario-specific reply.
        c.lastIntent = previousIntent;
        reply = ({ start: startReply, group: groupReply, teacher: teacherReply, disagree: disagreeReply })[next.scenarioId](next, text, intent);
      }
      if (intent === 'boundary') next.paused = true;
      if (intent === 'goodbye') next.ended = true;
    }
    c.lastIntent = intent;
    if (rejectedTopic) {
      c.avoidedTopic = c.topic;
      c.topic = null;
    }
    next.message = reply;
    next.history.push({ role: 'assistant', text: reply });
    // A browser demo keeps a bounded context. The UI may keep its own snapshots for edit/undo.
    next.history = next.history.slice(-25);
    return next;
  }

  function reflect(session, actions) {
    actions = actions || {};
    const c = session.context;
    let expression = c.expressionCount
      ? 'You used words about what you think, feel, want, or need. Which phrase felt most like your own voice?'
      : 'What did you want the other person to understand? You can try one sentence in your own words, or leave this open.';
    let interaction = c.questionCount
      ? 'You asked a question during the exchange. What did the reply help you understand, and was there anything you wanted to ask next?'
      : 'What did you notice in the other person’s replies? You could choose to respond, ask a question, or end the conversation.';
    let coping = session.safety
      ? 'The role-play was paused for a safety-related phrase. This is a scripted signal, not an assessment. You can leave the exercise and choose real-world support.'
      : session.paused || actions.paused
        ? 'You chose a pause. Taking a break is an available choice. What would help you decide whether to return, change the level, or stop?'
        : actions.changes || actions.retries
          ? 'You tried another way to respond. What felt different, and which version would you keep or change?'
          : c.copingCount
            ? 'You named uncertainty, a feeling, a boundary, or a possible compromise. What felt manageable, and what would you want to change?'
            : 'Was there a moment that felt uncertain? You can name one thing that helped, choose a different level, or stop here.';
    if (!session.turnCount) {
      expression = 'You did not need to send a message to use this space. Was there anything you wanted to say, or would you rather leave it for another time?';
      interaction = 'There is no conversation to review yet. You can choose a starter, try a different scenario, or finish here.';
    }
    return { expression, interaction, coping };
  }

  return Object.freeze({ scenarios, levels, createSession, respond, reflect, version: 'scripted-demo-v1' });
});

