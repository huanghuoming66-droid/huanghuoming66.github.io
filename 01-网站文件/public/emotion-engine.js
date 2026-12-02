// MindGuard supports ages 13–15. These rules offer word clues for user confirmation.
// They do not assess a disorder or determine that a person is safe.
function analyzeEmotions(input, language = 'zh') {
  const english = language === 'en';
  const text = typeof input === 'string' ? input.normalize('NFKC').replace(/[’‘]/g, "'").trim() : '';
  const definitions = [
    {id:'anxiety', label:'担心或紧张', terms:['焦虑','紧张','担心','忐忑','不安','担心脸红','anxious','worried','nervous']},
    {id:'fear', label:'害怕', terms:['害怕','恐惧','我怕','怕答错','怕被笑话','怕被评价','怕丢脸','怕出丑','怕被注意','scared','afraid']},
    {id:'embarrassment', label:'尴尬或觉得丢脸', terms:['尴尬','觉得丢脸','很丢脸','觉得出丑','很不好意思','embarrassed','ashamed']},
    {id:'sadness', label:'难过或低落', terms:['难过','伤心','想哭','哭了','沮丧','低落','失落','悲伤','心酸','委屈','不开心','不高兴','sad','upset','unhappy']},
    {id:'anger', label:'生气或烦躁', terms:['生气','愤怒','恼火','气愤','烦躁','火大','气死','angry','frustrated','irritated']},
    {id:'loneliness', label:'孤单或不被理解', terms:['孤独','孤单','寂寞','没有人理解','没人理解','lonely']},
    {id:'stress', label:'压力或疲惫', terms:['压力','疲惫','心累','很累','有点累','好累','太累','累了','累得','焦头烂额','stressed','exhausted']},
    {id:'confusion', label:'困惑', terms:['困惑','迷茫','很疑惑','有点疑惑','confused']},
    {id:'overwhelm', label:'应付不过来', terms:['应付不过来','承受不住','扛不住','忙不过来','overwhelmed','too much to handle']},
    {id:'numbness', label:'麻木或没什么感觉', terms:['麻木','没什么感觉','没有什么感觉','什么感觉都没有','numb','feel nothing']},
    {id:'hopefulness', label:'有希望', terms:['看到希望','看到了希望','有希望','充满希望','很有盼头','有了盼头','hopeful']},
    {id:'calm', label:'平静或放松', terms:['平静','放松','安心','踏实','轻松','安稳','自在','缓过来了','松了口气','calm','relaxed','at ease']},
    {id:'joy', label:'开心或愉快', terms:['开心','高兴','快乐','兴奋','喜悦','幸福','满足','感激','happy','joyful','excited','grateful']},
  ];
  const phrases = text.split(/[.。！？!?，,；;\n]+/).map(part => part.trim()).filter(Boolean);
  const feelings = new Map();
  const context = {
    school: /学校|老师|同学|同桌|班里|班级|课堂|上课|回答问题|发言|汇报|作业|考试|成绩|\b(?:school|teachers?|classmates?|class|classroom|homework|exams?|grades?|answering questions|speaking in class)\b/i.test(text),
    peer: /同学|同桌|朋友|友谊|小组|交友|交朋友|别人怎么看|被评价|外貌|长相|身材|痘痘|发型|自己很丑|自己难看|\b(?:classmates?|friends?|friendships?|peers?|group|appearance|looks?|acne|hair|ugly|judged|embarrass)\b/i.test(text),
    online: /群聊|班级群|群里|踢出群|拉黑|网聊|评论区|发照片|朋友圈|网上|私信|\b(?:group chat|online|social media|comments?|posted|photos?|private messages?|blocked)\b/i.test(text),
    family: /家里|父母|家长|监护人|爸爸|妈妈|爸妈|家人|\b(?:family|parents?|guardians?|mum|mom|dad|mother|father|at home)\b/i.test(text),
  };
  const environmentalTerms = [
    '被欺负','欺负我','被孤立','孤立我','被排挤','排挤我','被排除','被嘲笑','嘲笑我','笑话我',
    '不理我','被冷落','被排除在外','不让我加入','不带我玩','把我踢出群','踢我出群','在群里骂我','群里骂我','给我起外号',
    '拿我的长相开玩笑','说我丑','骂我丑','说我胖','笑我胖','说我难看','偷拍我','发我的照片',
    '威胁我','要打我','打了我','扇我','推我','堵我','骂我去死',
    'bullying me','bully me','bullied me','being bullied','being excluded','excluded me','excluding me',
    'left me out','leave me out','leaving me out','make fun of me','made fun of me','making fun of me',
    'laugh at me','laughed at me','laughing at me','call me names','called me names','calling me names',
    'call me ugly','called me ugly','calling me ugly','ignore me','ignored me','ignoring me',
    "won't let me join",'will not let me join','not letting me join','kick me out of the group chat',
    'kicked me out of the group chat','threaten me','threatened me','threatening me',
    'shared my photo without asking','sharing my photos without asking',
  ];
  const environmentEvidence = new Set();
  let actualEnvironment = false;
  let anticipatedEnvironment = false;
  let safetyLevel = 'none';
  let reportedPersistence = false;
  const impactEvidence = new Set();

  function isFictional(part) {
    return /新闻|报道|电影|小说|故事|台词|书里|游戏里|(?:教学|科普|剧情|动画)视频里/.test(part) ||
      /\b(?:in (?:a|the) (?:movie|film|novel|story|game)|the news|news report|a fictional character)\b/i.test(part) ||
      /^(?:a movie|a story)\b/i.test(part);
  }

  function isReported(part) {
    const unquoted = part.replace(/[“「『"‘][^”」』"’]*[”」』"’]/g, ' ');
    if (/(?:我觉得|我感到|我感觉|我很|我有点|让我感到|让我觉得|让我很)|\bI\s+(?:feel|felt|am|was|get|got)\b|\b(?:makes?|made)\s+me\s+feel\b/i.test(unquoted)) return false;
    return isFictional(part) ||
      /^(?:我的?|我)?(?:朋友|同学|同事|姐姐|妹妹|哥哥|弟弟|他|她|他们|她们)(?:最近|今天|这几天|一直)?(?:说|觉得|感到|很|非常|特别|有点|要|想|正在|对我说|跟我说|告诉我)/.test(part) ||
      /^(?:(?:my|a|the)\s+)?(?:friends?|classmates?|he|she|they|someone)\s+(?:says?|said|told|is|are|feels?|felt|wants?|wanted|has|have|was|were)\b/i.test(part);
  }

  function isNegated(part, index) {
    const prefix = part.slice(Math.max(0, index - 45), index).toLowerCase();
    if (/(?:不是不|并非不|没有不)(?:觉得|感到|很|太|那么|真的)*$/.test(prefix)) return false;
    return /(?:并不|并非|不是|从不|不再|没有|没|不|未)(?:觉得|感到|感觉|那么|这么|很|太|特别|真的|再|会|想|是|也|能|要|一点)*$/.test(prefix) ||
      /\b(?:not|never|don't|do not|doesn't|didn't|cannot|can't|no longer)\s*(?:(?:really|currently|now|feel|feeling|be|being|very|quite|at all|want to|going to)\s*)*$/.test(prefix);
  }

  function matches(part, term) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expression = /^[a-z' -]+$/i.test(term) ? new RegExp('\\b' + escaped + '\\b', 'gi') : new RegExp(escaped, 'g');
    return Array.from(part.matchAll(expression)).filter(match => {
      const start = term.startsWith('怕') && part[match.index - 1] === '害' ? match.index - 1 : match.index;
      return !isNegated(part, start);
    });
  }

  function checkEnvironment(part) {
    if (isFictional(part)) return;
    const found = environmentalTerms.filter(term => matches(part, term).length);
    const quotedCriticism = /(?:同学|朋友|他们|她们|有人|群里).{0,12}(?:说|骂|叫).{0,8}[“「『"](?:你|我).{0,6}(?:丑|胖|恶心|废物|没用|滚)/.test(part) ||
      /\b(?:classmates?|friends?|they|someone|people)\b.{0,30}\b(?:said|say|called|call)\b.{0,15}["“](?:you|i)(?:'re| are| am)?\s+(?:ugly|fat|useless|disgusting)/i.test(part);
    if (!found.length && !quotedCriticism) return;
    for (const term of found) environmentEvidence.add(term);
    if (quotedCriticism) environmentEvidence.add('对外貌或个人的攻击');
    // Mentioning a worry calls for clarification, rather than a bullying conclusion.
    const englishPast = found.some(term => /^(?:bullied|excluded|left|made|laughed|called|ignored|kicked|threatened|shared)\b/.test(term)) ||
      /\b(?:because|keep|keeps|kept|are|is|were|was|have been|has been)\s+(?:bullying|excluding|ignoring|calling|laughing|making)\b/i.test(part);
    const anticipated = /(?:怕|担心|万一|如果|会不会|可能会).{0,18}(?:嘲笑|笑话|排挤|孤立|不理|加入|外号|踢.{0,3}群|打我|欺负|说我|发我的照片)/.test(part) ||
      (!englishPast && /\b(?:afraid|scared|worried|worry|fear|what if|might|may|could|will)\b.{0,100}\b(?:bully|bullied|bullying|exclude|excluded|excluding|ignore|laugh|make fun|call|leave|kick|hurt)\b/i.test(part));
    if (anticipated) anticipatedEnvironment = true;
    else actualEnvironment = true;
  }

  function checkSafety(part) {
    // A real person's reported danger still needs human attention.
    // Quotes can be a real disclosure. Only feeling-label extraction strips quotes.
    const ownWords = part;
    const unquoted = part.replace(/[“「『"‘][^”」』"’]*[”」』"’]/g, ' ');
    const ownIntent = /我(?:现在|已经|真的|马上|就|正在|还|也|刚刚|从来|并不|没有|没|不)*(?:想|要|准备|打算|决定|不想活|自残|被打|不安全)/.test(unquoted) ||
      /\bI\s+(?:(?:really|currently|now|still|already)\s+)?(?:want|plan|intend|am going|need urgent help|cannot stay safe|can't stay safe|am not safe|do not want to live|don't want to live)\b/i.test(unquoted);
    if (isFictional(part) && !ownIntent) return;
    const intent = /不想活(?:了|下去)?|(?:想|要|准备|打算|决定)(?:去|马上|立刻|就|真的)?(?:自杀|自残|割腕|服毒|伤害自己|割自己|杀死自己|结束生命|跳楼|跳桥|死|杀了他|杀了她|杀人|伤害别人)|(?:正在|已经|刚刚)(?:自杀|自残|割腕|服毒|伤害自己)|\b(?:(?:wants? to|going to|planning to|plan to|intend to)\s+(?:die|kill myself|hurt myself|self-harm|end my life|jump (?:off|from) (?:a |the )?(?:roof|bridge|building)|hurt someone|kill someone)|(?:don't|do not) want to live|suicidal|self-harm(?:ing)?|(?:am|have been) (?:cutting|hurting) myself)\b/gi;
    const dangerousMatches = Array.from(ownWords.matchAll(intent)).filter(match => {
      const prefix = ownWords.slice(Math.max(0, match.index - 35), match.index);
      const aboutSomeoneElse = /(?:他|她|那个人|有人|男孩|女孩|主人公|角色)(?:现在|马上|已经|正在|真的|也|就)*$/.test(prefix) ||
        /\b(?:he|she|they|my friend)\s+(?:(?:is|are|really|currently|now)\s+)*$/i.test(prefix);
      const idiom = match[0].endsWith('想死') && /^[你您他她]/.test(ownWords.slice(match.index + match[0].length));
      return !aboutSomeoneElse && !idiom && !isNegated(ownWords, match.index);
    });
    const dangerous = dangerousMatches.length > 0;
    const immediate = dangerousMatches.some(match => {
      const context = ownWords.slice(Math.max(0, match.index - 25), match.index + match[0].length);
      const after = ownWords.slice(match.index + match[0].length);
      return /现在|马上|立刻|正在|已经|刚刚|拿着刀|\b(?:already|right now|currently|now)\b/i.test(context) || /^\s*(?:right now|now|tonight)\b/i.test(after);
    });
    const victim = Array.from(ownWords.matchAll(/(?:有人|他|她|同学).{0,8}(?:正在|马上|现在).{0,5}(?:打我|伤害我)|我(?:现在|正在)(?:被打|有危险|不安全|被困)|\b(?:someone|he|she|they|a classmate)\s+(?:is|are)\s+(?:currently\s+|now\s+)?(?:hurting|hitting|attacking)\s+me\b/gi)).some(match =>
      !isNegated(ownWords, match.index) && !/(?:没有|并不|不是|并非)(?:正在|现在|马上)/.test(match[0]));
    const threat = ['威胁我','要打我','被威胁','觉得不安全','不能保证安全','threatening me','threatened me','told me they will hurt me','feel unsafe'].some(term => matches(ownWords, term).length);
    const explicitEmergency = ['救命','现在需要紧急帮助','有人正在伤害我','无法保证自己安全','不能保证自己安全','没有办法保证自己安全','need urgent help','need emergency help','this is an emergency','cannot stay safe',"can't stay safe",'cannot keep myself safe',"can't keep myself safe",'am in danger','am not safe','someone is hurting me'].some(term =>
      matches(ownWords, term).some(match => {
        const before = ownWords.slice(Math.max(0, match.index - 12), match.index);
        return !/(?:不用|不需要|不必|没有喊|没喊|并未喊|没有说|没说|不是在喊).{0,2}$/.test(before) &&
          !(term === '现在需要紧急帮助' && /(?:不|没有)(?:在)?$/.test(before));
      }));
    const thirdPartyDanger = isReported(part) && ['不想活','想自杀','想自残','想死','要自杀','要自残','准备自杀','想结束生命','已经自残','已经割腕','正在被打','正在被伤害','want to die','wants to die','want to kill myself','wants to kill herself','wants to kill himself','hurt myself','hurting herself','hurting himself','suicidal','self-harming','being hurt','being attacked','need urgent help','in danger','cannot stay safe',"can't stay safe",'cannot keep myself safe',"can't keep myself safe"].some(term =>
      matches(part, term).some(match => !(term === '想死' && /^[你您他她]/.test(part.slice(match.index + term.length)))));
    const ambiguousDanger = /不是没有想过(?:自杀|自残)|并不是不想活/.test(ownWords);
    // Conservative examples of acute harm, not a complete or validated detector.
    const acuteHarm = Array.from(ownWords.matchAll(/(?:已经|刚刚|正在)(?:吞|吃|服用?)(?:下|了)?(?:一整?瓶|一整?盒|很多|大量)(?:药|药片)|(?:服药|用药|药物)过量|\b(?:have|has|had)\s+(?:already\s+)?(?:taken|swallowed)\s+(?:an?\s+)?overdose\b|\b(?:overdosed|overdosing)\b/gi)).some(match => !isNegated(ownWords, match.index));
    if (explicitEmergency || victim || acuteHarm || (dangerous && immediate)) safetyLevel = 'urgent';
    else if ((dangerous || threat || thirdPartyDanger || ambiguousDanger) && safetyLevel !== 'urgent') safetyLevel = 'check';
  }

  for (const part of phrases) {
    checkSafety(part);
    checkEnvironment(part);
    if (isReported(part)) continue;
    const ownWords = part.replace(/[“「『"‘][^”」』"’]*[”」』"’]/g, ' ');
    if (/(?:持续|已经|连续)(?:了|有)?[一二三四五六七八九十两\d]+(?:个)?(?:周|月)|(?:这|近)[一二三四五六七八九十两\d]+(?:个)?(?:周|月)(?:以来|一直|每天|几乎每天)|好几(?:周|个月)|很长时间|长期/.test(ownWords) &&
        !/(?:没有|并非|不是)(?:持续|长期)/.test(ownWords)) reportedPersistence = true;
    const englishDuration = Array.from(ownWords.matchAll(/\b(?:for|over)\s+(?:(?:a|one|two|three|four|five|six|several|many|a few|\d+)\s+)?(?:weeks?|months?|a long time)\b|\b(?:for a long time|every day for weeks)\b/gi));
    if (englishDuration.some(match => !isNegated(ownWords, match.index))) reportedPersistence = true;
    for (const term of ['不敢去学校','不去学校','没法去学校','不能去上学','上不了学','没法上课','无法上课','没法学习','学不进去','睡不着','失眠','吃不下','无法吃饭','影响睡眠','影响上学','影响学习','影响和朋友相处','不能和朋友相处',"can't sleep",'cannot sleep','not sleeping','unable to sleep',"can't go to school",'cannot go to school','missing school','missed school',"can't study",'cannot study','unable to study',"can't eat",'cannot eat','affecting my sleep','affecting school','affecting my schoolwork','affects my schoolwork','affecting my friendships','stopping me from going to school']) {
      if (matches(ownWords, term).length) impactEvidence.add(term);
    }
    for (const definition of definitions) {
      const found = definition.terms.filter(term => matches(ownWords, term).length);
      if (!found.length) continue;
      const previous = feelings.get(definition.id);
      const evidence = Array.from(new Set([...(previous?.evidence || []), ...found])).slice(0, 3);
      feelings.set(definition.id, {id:definition.id, label:definition.label, evidence});
    }
  }

  const emotions = Array.from(feelings.values());
  const positive = emotions.some(item => ['joy','calm','hopefulness'].includes(item.id));
  const difficult = emotions.some(item => !['joy','calm','hopefulness'].includes(item.id));
  const bullyingSignals = environmentEvidence.size > 0;
  const environment = {
    bullyingSignals,
    evidence:Array.from(environmentEvidence).slice(0, 4),
    status:actualEnvironment ? 'reported' : anticipatedEnvironment ? 'anticipated' : 'not_mentioned',
    prompt:actualEnvironment ? '你提到别人对你的做法。你的经历值得认真对待。' :
      anticipatedEnvironment ? '你担心别人会怎样对你。我们可以慢慢说清楚。' : '你可以只说你愿意说的部分。',
  };
  const needsReview = !emotions.length || (positive && difficult) || bullyingSignals || safetyLevel !== 'none';
  let summary = '还没听清你的感受。你可以自己选词，也可以跳过。';
  if (emotions.length > 2) summary = '你可能同时有几种感受。看看哪些词更贴近你。';
  else if (emotions.length) summary = `我听到了${emotions.map(item => item.label).join('、')}的线索。你可以修改这些词。`;
  let support = {
    role:'school_counselor', label:'学校心理老师',
    reason:'如果你愿意，可以请学校心理老师陪你说说这件事。',
  };
  if (difficult && !context.school && !context.peer) {
    support = {
      role:'mental_health_professional', label:'心理咨询专业人员',
      reason:'可以找资质核实过、接待青少年的专业人员一起聊聊。',
    };
  }
  if (!difficult && positive) {
    support = {role:'trusted_adult', label:'你信任的大人', reason:'如果你愿意，可以和信任的大人分享。也可以先留给自己。'};
  }
  if (actualEnvironment) {
    support = {role:'trusted_adult', label:'能保护你的老师或大人', reason:'可以一起想办法处理排斥或伤害。由你选择信任谁。'};
  }
  const furtherAssessment = reportedPersistence && impactEvidence.size > 0;
  if (furtherAssessment && !actualEnvironment) {
    support = {role:'mental_health_professional', label:'接待青少年的专业人员', reason:'你说这种情况持续了一段时间，也影响了日常生活。可以请专业人员进一步了解。'};
  }
  if (safetyLevel !== 'none') {
    support = {
      role:'trusted_adult', label:'身边能保护你的大人',
      reason:'请让可信任的大人了解情况。一起确认你或朋友现在是否安全。',
    };
  }
  const safetyMessage = safetyLevel === 'urgent'
    ? '可能有眼前的危险。请马上去能保护你的大人身边。必要时联系当地紧急服务。'
    : safetyLevel === 'check'
      ? '你提到了安全方面的担忧。请尽快和能保护你的大人一起确认情况。'
      : '';
  let question = '这件事让你感觉怎么样？';
  if (!text) question = '你想先说哪一件小事？';
  else if (emotions.length) question = '这些词里，哪些接近你现在的感受？';
  else if (/(?:一个人|不爱说话|不想说话|不想交朋友|不想跟同学)/.test(text)) question = '你对现在这样的相处方式感觉怎么样？';
  if (anticipatedEnvironment && !actualEnvironment) question = '这些事已经发生过，还是你担心会发生？';
  if (actualEnvironment) question = '这件事现在还在发生吗？';
  if (safetyLevel !== 'none') question = '你现在能联系到一位可信任的大人吗？';
  const routing = safetyLevel !== 'none'
    ? {path:'C', label:'先联系能保护你的大人', reason:'你提到了安全方面的担忧。需要由真人一起确认和处理。'}
    : furtherAssessment
      ? {path:'B', label:'建议进一步了解', reason:'你明确提到情况持续了一段时间，并影响了日常生活。可以请专业人员进一步了解。'}
      : {path:'A', label:'先表达和确认感受', reason:actualEnvironment ? '你提到了排斥或伤害。先听清你的经历，并寻找能保护你的大人。' : '先确认你说出的感受，再由你选择是否寻求支持。'};
  const output = {
    ageRange:[13,15], method:'rules', emotions, summary, needsReview, support,
    confirmationRequired:true, context, environment, question, routing,
    safety:{level:safetyLevel, message:safetyMessage, requiresHumanReview:safetyLevel !== 'none'},
  };
  if (!english) return output;

  // The same transparent rules accept either language. English mode also localizes
  // evidence descriptions, so Chinese input cannot leak untranslated UI copy.
  const englishLabels = {
    anxiety:'Worried or nervous', fear:'Scared', embarrassment:'Embarrassed',
    sadness:'Sad or upset', anger:'Angry or frustrated', loneliness:'Lonely or unheard',
    stress:'Stressed or tired', confusion:'Confused', overwhelm:'Overwhelmed',
    numbness:'Numb or feeling little', hopefulness:'Hopeful', calm:'Calm or relaxed', joy:'Happy',
  };
  output.emotions = emotions.map(item => ({
    ...item, label:englishLabels[item.id],
    evidence:Array.from(new Set(item.evidence.map(term => /[\u3400-\u9fff]/.test(term)
      ? 'A word you used for ' + englishLabels[item.id].toLowerCase() : term))),
  }));
  output.summary = !emotions.length
    ? 'I have not heard a clear feeling word yet. You can choose your own words or skip this.'
    : emotions.length > 2
      ? 'You may have a few feelings at once. You can change these words.'
      : 'I noticed words for ' + output.emotions.map(item => item.label.toLowerCase()).join(' and ') + '. You can change them.';
  output.environment.evidence = Array.from(new Set(environment.evidence.map(term => /[\u3400-\u9fff]/.test(term)
    ? 'Possible exclusion, criticism or harm was mentioned' : term)));
  output.environment.prompt = actualEnvironment
    ? 'You mentioned how someone is being treated. That experience matters.'
    : anticipatedEnvironment ? 'You are worried about how others might act. We can take it slowly.'
      : 'You only need to share what you want to.';
  output.support = {role:'school_counselor', label:'School counselor', reason:'If you want, a school counselor can listen and help you think this through.'};
  if (difficult && !context.school && !context.peer) output.support = {
    role:'mental_health_professional', label:'A professional who works with young people',
    reason:'You can ask a trusted adult to help find a qualified professional who works with young people.',
  };
  if (!difficult && positive) output.support = {
    role:'trusted_adult', label:'An adult you trust',
    reason:'You can share this with someone you trust, or keep it to yourself for now.',
  };
  if (actualEnvironment) output.support = {
    role:'trusted_adult', label:'A teacher or adult who can help protect you',
    reason:'They can help with exclusion or harm. You can choose someone you trust.',
  };
  if (furtherAssessment && !actualEnvironment) output.support = {
    role:'mental_health_professional', label:'A professional who works with young people',
    reason:'You said this has lasted a while and affects daily life. A professional can help you understand it.',
  };
  if (safetyLevel !== 'none') output.support = {
    role:'trusted_adult', label:'An adult who can help keep you safe',
    reason:'Please tell a trusted adult. They can help check that you or your friend are safe.',
  };
  output.safety.message = safetyLevel === 'urgent'
    ? 'There may be danger right now. Go to an adult who can protect you. Contact local emergency services if needed.'
    : safetyLevel === 'check' ? 'You mentioned a safety concern. Please ask a trusted adult to help check what is happening.' : '';
  output.question = !text ? 'What would you like to share first?'
    : emotions.length ? 'Which of these words fit how you feel?'
      : /(?:一个人|不爱说话|不想说话|不想交朋友|不想跟同学)|\b(?:being alone|on my own|quiet|keep to myself)\b/i.test(text)
        ? 'How do you feel about spending time this way?' : 'How does this situation feel for you?';
  if (anticipatedEnvironment && !actualEnvironment) output.question = 'Has this happened, or is it something you worry might happen?';
  if (actualEnvironment) output.question = 'Is this still happening now?';
  if (safetyLevel !== 'none') output.question = 'Can you reach an adult you trust right now?';
  output.routing = safetyLevel !== 'none'
    ? {path:'C', label:'Reach an adult who can help keep you safe', reason:'You mentioned a safety concern. A real person needs to help check and respond.'}
    : furtherAssessment
      ? {path:'B', label:'Consider a professional check-in', reason:'You said this has lasted a while and affects daily life. A professional can help you understand it.'}
      : {path:'A', label:'Express and check your feelings', reason:actualEnvironment
        ? 'You mentioned exclusion or harm. Your experience matters. A trusted adult can help protect you.'
        : 'First, check the feelings you have shared. Then choose whether you want more support.'};
  return output;
}
