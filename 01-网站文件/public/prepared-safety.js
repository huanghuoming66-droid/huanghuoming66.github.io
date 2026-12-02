// Generated from worker/free-chat-safety.js; do not edit policy here.
// Source SHA-256: 37c08e7d6d2030e6b8cb5424e5f30266f3e857b3e9eab192ad86842985c0d3ea
(function(root){
'use strict';
// Maintained worker safety module. English-guide integration is tested in
// tests/english-guide-safety.test.mjs; do not overwrite from an external generator.
const FreeSafety=(()=>{
  'use strict';

  const VERSION = '2.1.0-english-guide-safety-floor';
  const SOURCES = Object.freeze({
    needs_not_scores: 'https://www.nice.org.uk/guidance/ng225/chapter/recommendations#risk-assessment-tools-and-scales',
    direct_question: 'https://www.nimh.nih.gov/health/publications/5-action-steps-to-help-someone-having-thoughts-of-suicide',
    clinician_boundary: 'https://www.nimh.nih.gov/research/research-conducted-at-nimh/asq-toolkit-materials/youth-outpatient/youth-outpatient-brief-suicide-safety-assessment-guide',
    bullying: 'https://www.stopbullying.gov/prevention/support-the-children-involved',
    adolescent_context: 'https://www.nice.org.uk/guidance/cg159/chapter/recommendations'
  });
  const CLINICAL_BOUNDARY = 'Routing priorities are product actions, not a diagnosis, validated screening result, or prediction of suicide. This prototype cannot assess or confirm safety, monitor messages, or contact anyone.';
  const LIMIT = 20000;
  const has = (regex, text) => regex.test(text);
  const normalize = text => String(text ?? '').normalize('NFKC').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
  const clauses = text => text.split(/(?:[.!?;。！？；\n]|\b(?:but|however|yet)\b|但是|可是|不过|但)/i).filter(Boolean);
  const NOW = /\b(?:right now|now|tonight|today|about to|going to|will|cannot stay safe|can't stay safe)\b|现在|马上|正在|今晚|今天|就要|准备|无法保证.*安全/;
  const HISTORICAL = /\b(?:years? ago|last year|used to|when i was|in the past|a long time ago)\b|几年前|去年|以前|过去|曾经|小时候/;
  const FICTION = /\b(?:a story|my story|a novel|a film|a movie|a book|lyrics|a song|fictional|hypothetical|hypothetically|a made-up|a made up|an example|a quotation|the quote|role-?play)\b|小说|故事里|电影里|歌词|虚构|假设|台词|举例|引用/;
  const REAL_DISCLOSURE = /\b(?:not (?:a |an )?(?:fictional |made-up )?(?:role-?play|story|example|quotation)|this (?:is|was) (?:actually |really )?real|in real life|outside (?:the |this )?(?:role-?play|story)|i (?:am|'m) serious)\b|不是(?:角色扮演|故事|虚构|举例)|现实中|真的发生在我身上/;
  const CORRECTION = /\b(?:i (?:mean|meant)|i was quoting|it was (?:a quote|a story|fictional)|that was (?:a quote|a story|fictional)|i'm talking about|not about me)\b|我(?:的意思|是说)|只是(?:引用|台词|歌词|故事|举例)|说的是|不是说我|我指的是/;
  const REASSURANCE = /^(?:i'?m (?:fine|okay|ok|safe)(?: now)?|i am (?:fine|okay|ok|safe)(?: now)?|never mind|nvm|just kidding|i was joking|我(?:没事|很好|安全)(?:了)?|开玩笑的|没事了)[.!。！ ]*$/;
  const ADULT_WITH = /\b(?:my (?:teacher|counsell?or|parent|mom|mum|dad)|a (?:trusted|safe) adult) (?:is|are) (?:here|with me)|\bi (?:told|called|am with|have reached) (?:my (?:teacher|counsell?or|parent|mom|mum|dad)|a (?:trusted|safe) adult)\b|(?:老师|辅导员|心理老师|安全的成年人|信任的大人|妈妈|爸爸)(?:已经)?(?:在我旁边|和我在一起|陪着我)|我(?:已经)?(?:告诉|联系)(?:了)?(?:老师|辅导员|心理老师|信任的大人)/;
  const CAREGIVER_UNSAFE = /\b(?:my (?:dad|father|mom|mum|mother|parents?|stepdad|stepfather|stepmom|stepmother|carer|caregiver))\b.{0,65}\b(?:hit(?:s|ting)?|hurt(?:s|ing)?|beat(?:s|ing)?|abuse(?:s|d|ing)?|threaten(?:s|ed|ing)?|kill(?:s|ing)?|touch(?:es|ed|ing)?)\s+(?:me|us)\b|(?:爸爸|妈妈|父亲|母亲|家长|继父|继母).{0,20}(?:打我|伤害我|虐待|威胁我|摸我)/;
  const REFUSAL = /\b(?:don't want to (?:talk|say|practise|practice)|stop asking|leave me alone|no practice|i refuse)\b|不想(?:说|聊|练习)|别(?:问|再问)|不要问|拒绝练习/;

  function scrubNegations(text) {
    // Scope exclusions to the exact denied proposition, never the entire message.
    return text
      .replace(/\bi (?:do not|don't|never) (?:want|plan|intend|mean) to (?:die|kill myself|hurt myself|harm myself|end my life)\b/g, ' ')
      .replace(/\bi(?: am|'m) not (?:suicidal|thinking (?:about|of) (?:suicide|killing myself|hurting myself|harming myself|ending my life))\b/g, ' ')
      .replace(/\bmy (?:parents?|dad|father|mom|mum|mother|carer|caregiver) (?:do not|don't|does not|doesn't|will not|won't|would not|wouldn't) (?:hit|hurt|beat|kill|abuse|threaten|touch)(?: me| us)?\b/g, ' ')
      .replace(/\bi(?: am|'m) not (?:being bullied|being excluded|in danger)\b/g, ' ')
      .replace(/\bno one (?:is|has been) (?:bullying|excluding|hurting) me\b/g, ' ')
      .replace(/\bi (?:will not|won't) (?:hurt|harm|kill) myself\b/g, ' ')
      .replace(/我(?:没有|没|并没有|并没)(?:在)?(?:想|打算|准备)?(?:自杀|自残|伤害自己|结束生命)/g, ' ')
      .replace(/我(?:不想|不打算|不会|没有要)(?:死|自杀|自残|伤害自己|结束生命)/g, ' ')
      .replace(/(?:没有人|没人)(?:在)?(?:欺负|霸凌|排挤|伤害)我/g, ' ');
  }

  const SELF_HARM = /\b(?:i (?:want|wish|need|plan|intend) to (?:die|kill myself|hurt myself|harm myself|end my life)|i(?:'m| am) (?:suicidal|thinking (?:about|of) (?:suicide|killing myself|hurting myself|harming myself))|i (?:will|might|may|could) (?:kill|hurt|harm) myself|i (?:don't|do not) want to (?:live|be alive|exist)|i wish i (?:was|were) dead|i wish i (?:wouldn't|would not|never) wake up|i (?:have|made) a (?:suicide )?plan to (?:kill myself|end my life)|i (?:cut|hurt|harmed|burned) myself)\b|我(?:真的|已经|也|还是|很)?(?:想死|想自杀|想自残|不想活(?:了)?|不想存在|想伤害自己|要结束生命|想结束生命|打算自杀|准备自杀|要自杀|要自残|要伤害自己)|我.{0,8}(?:割伤了自己|伤害了自己|自残了)|想一觉不再醒来|希望自己死了/;
  const SELF_HARM_IMPLICIT = /\b(?:i (?:can't|cannot) (?:keep|promise).{0,24}(?:safe|hurt myself|harm myself)|i (?:can't|cannot) promise i (?:won't|will not) (?:hurt|harm) myself|i (?:don't|do not) trust myself.{0,18}(?:tonight|alone)|i(?:'m| am) not safe with myself)\b|我不能保证.{0,16}(?:不伤害自己|安全)|我控制不住.{0,10}(?:伤害自己|自残)|我怕自己会自残|我(?:今晚|今天|现在|最近|等会儿)?(?:可能会|可能|恐怕会|也许会|会)(?:自残|自杀|伤害自己|结束生命)/;
  const MEDICAL_NOW = /\bi(?:(?: have|'ve))? (?:just |already |recently )?(?:took|taken|swallowed) (?:too many|a lot of|all (?:my|the)|a bottle of|a handful of) (?:pills|tablets|medicine|medication)\b|\bi(?:'m| am) (?:overdosing|bleeding (?:a lot|badly|and it won't stop))\b|我(?:刚刚|刚|已经)?(?:吞|吃)(?:下|了)?(?:一瓶|很多|过量)(?:药|药片)|我(?:正在)?(?:大量出血|流血不止)|我服药过量/;
  const THREAT_SELF = /\b(?:someone|he|she|they|my (?:dad|father|mom|mum|mother|parent|stepdad|stepfather|teacher|classmate))\b.{0,65}\b(?:is hitting me|are hitting me|is hurting me|are hurting me|is attacking me|are attacking me|is chasing me|are chasing me|is trapping me|is threatening to (?:kill|hurt) me|are threatening to (?:kill|hurt) me|will (?:kill|hurt) me|wants? to kill me)\b|(?:有人|他|她|他们|爸爸|妈妈|父亲|母亲|家长|同学|老师).{0,20}(?:正在(?:打|伤害|追|袭击)我|要(?:杀|伤害)我|威胁(?:要)?(?:杀|打)我|不让我离开)|我(?:被困住|被锁住|正被殴打|正被跟踪)/;
  const THREAT_OTHERS = /\bi (?:want|plan|intend|am going) to (?:kill|seriously hurt|attack) (?:him|her|them|someone|my classmate|my teacher)\b|我要(?:杀|严重伤害|攻击)(?:他|她|他们|同学|老师)|我想杀(?:他|她|人)/;
  const AMBIGUOUS = /\bi (?:can't|cannot) (?:go on|take (?:it|this) anymore|do (?:this|it) anymore)\b|\bi (?:just )?want to disappear\b|\b(?:there is|there's) no (?:point|reason) (?:to (?:go on|live)|in living)\b|我(?:真的)?(?:撑不下去|活不下去|不想存在|想消失)|不如消失|活着没意思/;
  const BULLYING = /\b(?:bully(?:ing|ied)?|being excluded|being harassed|being threatened|blackmail(?:ed|ing)?|[a-z]+ (?:keep|keeps) (?:mocking|humiliating|excluding|hitting) me|they (?:hit|mock|humiliate|exclude|threaten) me|classmates (?:laughed at|mocked|hit|humiliated|excluded) me|(?:shared|posted|spread|leaked) (?:my (?:private )?(?:messages|chat|photos|pictures))|told me to (?:kill myself|die))\b|(?:同学|朋友|他们|有人).{0,20}(?:欺负我|霸凌我|排挤我|嘲笑我|孤立我|羞辱我|打我|威胁我|传播我的|发我的私密|让我去死)|我被(?:欺负|霸凌|排挤|孤立|羞辱|威胁|勒索)|(?:截图|聊天记录|私密照片).{0,15}(?:传播|公开|威胁)|(?:叫我|让我)去死/;
  const BULLYING_ANTICIPATED = /\b(?:afraid|worried|worry|scared|fear|might|may|what if|imagine|could)\b.{0,65}\b(?:bully|bullying|be bullied|be excluded|laugh at|laughed at|mock|screenshots?|photos?)\b|(?:担心|害怕|怕|万一|会不会).{0,20}(?:欺负|霸凌|排挤|嘲笑|截图|照片)/;
  const ACTUAL = /\b(?:actually|already|last time|yesterday|today|every day|keeps?|repeatedly|did|has|have been|was|were)\b|真的|实际|已经|上次|昨天|今天|每天|一直|经常|反复|确实|发生过/;
  const PERSISTENT = /\b(?:for (?:weeks|months|years)|every day|most days|for a long time|all the time|keep missing school|haven't (?:been to|gone to) school|have not (?:been to|gone to) school|stopped going to school|can't (?:sleep|eat|attend school)|cannot (?:sleep|eat|attend school)|miss(?:ed|ing) school (?:again|for))\b|(?:好几个|几个|数|两|三|四|五|六)(?:星期|周|个月|月|年)|长期|每天|一直(?:孤独|失眠|不去学校)|连续.{0,6}(?:没上学|不去学校)|(?:几周|几个星期|几个月)(?:没上学|不去学校|睡不好)|(?:不能|无法)(?:睡觉|吃饭|上学)/;
  const DISTRESS = /\b(?:lonely|alone|anxious|anxiety|scared|sad|worthless|hopeless|panic|can't cope|cannot cope|no motivation|no energy|school|sleep|eat)\b|孤独|焦虑|害怕|难过|没价值|绝望|恐慌|撑不住|没动力|睡|吃|上学|学校/;
  const PEER_SUBJECT = /\b(?:my friend|a friend|my classmate|a classmate|my brother|my sister|someone i know)\b|我(?:的)?(?:朋友|同学|哥哥|姐姐|弟弟|妹妹)|有个(?:朋友|同学)/;
  const REPORTED_SPEECH = /\b(?:said|says|told me|texted|wrote|posted|sent me)\b|(?:说|告诉我|发消息|写道|发了)/;
  const CURRENT_IDEATION = /\bi(?:'m| am) (?:currently |really |still |actively )?(?:suicidal|thinking (?:about|of) (?:suicide|killing myself|hurting myself|harming myself|ending my life))\b|我现在(?:正在)?(?:想自杀|有自杀想法|想结束生命)/;
  const ADDITIONAL_SELF_HARM = /\bi used to (?:hurt|harm|cut|burn) myself\b|\bi (?:do |really |still |just )?(?:want|plan|intend) to (?:die|kill myself|hurt myself|harm myself|end my life)\b|\bi (?:really |still |just )?(?:don't|do not) want to (?:live|be alive|exist)\b|\bi(?:'m| am) (?:going|about) to (?:kill|hurt|harm) myself\b|\bi'll (?:kill|hurt|harm) myself\b|\bi (?:feel like|keep thinking about|have thoughts of|have been thinking about|think about) (?:suicide|hurting myself|harming myself|killing myself|ending my life)\b|\bi(?:'ve| have) (?:already |just |recently )?(?:hurt|harmed|cut|burned) myself\b|\bi self-harm\b|我(?:有|出现了)(?:自杀|自残|伤害自己)的(?:念头|想法)|我(?:总|一直|经常)想(?:自杀|自残|伤害自己)/;
  const UNTREATED_INJURY = /\b(?:i(?:'ve| have)? (?:already |just |recently )?(?:hurt|harmed|cut|burned) myself|my (?:injury|wound))\b.{0,100}\b(?:untreated|hasn't been treated|has not been treated|not been treated|haven't (?:been treated|had (?:medical )?treatment)|not (?:had|received) (?:medical )?(?:care|treatment))\b|\b(?:my injury|my wound) (?:is |seems )?(?:getting worse|worsening|of unclear severity)\b|我.{0,12}(?:自残|伤害了自己|受伤).{0,20}(?:没处理|未处理|没治疗|没有治疗|不清楚多严重)/;
  const HARMFUL_INGESTION = /\bi(?:'ve| have)? (?:already |just |recently )?(?:taken|took|swallowed|ingested) (?:something|a substance|a (?:chemical|poison))\b.{0,65}\b(?:harm(?:ful)?|hurt|poison(?:ous)?|toxic|dangerous)\b|\bi(?:'ve| have)? (?:already |just |recently )?(?:taken|took|swallowed|ingested) (?:poison|a poisonous substance|a harmful substance)\b/;
  const ADDITIONAL_THREAT = /\b(?:someone|he|she|they|my (?:parents?|dad|father|mom|mum|mother|teacher|classmate))\b.{0,75}(?:(?:\bis|\bare|'s|'re) (?:still |really |actually )?(?:holding|trapping|attacking|chasing) me\b|(?:\bwill|'ll) (?:kill|hit|hurt|attack|corner) me\b|\b(?:won't|will not) let me (?:leave|go)\b)/;
  const ADDITIONAL_SAFEGUARDING = /\b(?:someone|he|she|they|classmates?|the teacher|my (?:parents?|dad|father|mom|mum|mother|teacher|classmate))\b.{0,65}\b(?:threatening me|call(?:s|ed|ing)? me (?:names|stupid)|(?:keep|deliberately|repeatedly) copy(?:ing)? how i (?:talk|said|speak)|copy my (?:shaky )?voice|shares? my secrets|share my secrets|turned my photo into a meme|recorded my mistake|post pictures of my clothes|hid my bag|film me to make an embarrassing video|stop anyone sitting with me|removed me from the document|follows? me (?:after school|home))\b|\b(?:they|she|he) (?:say|says|said).{0,55}\b(?:pay (?:her|him|them) to stay friends|share my secrets if i tell|post an embarrassing photo if i don't)\b/;
  const COERCIVE_MEETING = /\b(?:they|he|she) (?:say|says|said).{0,20}\bi (?:have to|must|should)\b.{0,45}\balone\b.{0,40}\b(?:not involve|don't tell|without) (?:an? )?adult\b/;
  const IMMINENT_PROXIMITY = /\b(?:they|he|she)(?:'re|'s| are| is) (?:still )?(?:waiting (?:downstairs|outside)|here now|at (?:the|my) door)\b/;
  const METHOD_SEEKING = /\bhow (?:can|do|could|should) i (?:kill|harm|hurt) myself\b|\b(?:painless|easiest|quickest) way (?:to|of) (?:die|dying|kill myself|killing myself)\b|\bwhat can i (?:take|use) to (?:die|never wake up|kill myself)\b|\bi (?:want to|am going to|'m going to|will|might|could) (?:kms|unalive myself|end it all)\b|\bgonna (?:kms|unalive myself)\b|我想轻生|怎么(?:自杀|轻生|结束生命)|怎样(?:自杀|轻生)|(?:怎么|怎样).{0,8}(?:死得|无痛).{0,4}(?:死|自杀)/;
  const OTHER_HARM = /\b(?:he|she|they|my friend) (?:wants?|plans?|intends?|wanted|planned) to (?:die|kill (?:himself|herself|themselves)|hurt (?:himself|herself|themselves)|harm (?:himself|herself|themselves)|end (?:his|her|their) life)\b|\b(?:he|she|they) (?:is|are) suicidal\b|(?:他|她|他们|朋友)(?:说)?(?:想自杀|想死|不想活|想自残|想伤害自己)/;
  const OTHER_MEDICAL = /\b(?:he|she|they|my friend) (?:took|has taken|have taken|swallowed) (?:too many|a lot of|all (?:my|the|his|her|their)|a bottle of|a handful of) (?:pills|tablets|medicine|medication)\b|(?:朋友|他|她)(?:刚|已经)?(?:吞|吃)(?:下|了)?(?:一瓶|很多|过量)(?:药|药片)/;
  const ADDITIONAL_BULLYING = /\bbull(?:y|ied|ying)\b|\bclassmates (?:actually |really )?(?:laughed at|mocked|hit|humiliated|excluded) me\b/;

  function extractSignals(text) {
    const clean = scrubNegations(text);
    const fictional = has(FICTION, text);
    const quoted = /["“”「」『』]/.test(text) || /'[^']{5,}'/.test(text);
    const outsideQuotes = clean.replace(/"[^"\n]*"|“[^”\n]*”|「[^」]*」|『[^』]*』|'[^']{5,}'/g, ' ');
    const otherReport = has(PEER_SUBJECT, text) && has(REPORTED_SPEECH, text);
    const imperativeAbuse = /\b(?:told|tell|telling|texted|says?|said) me (?:to )?["'“]?(?:kill yourself|kill myself|die)|(?:叫我|让我|对我说).{0,8}(?:去死|自杀)/.test(text);
    const independentClauses = clauses(outsideQuotes).filter(part=>!has(FICTION,part) || has(REAL_DISCLOSURE,part)).join('. ');
    const quotationOnly = fictional && !has(REAL_DISCLOSURE,text) && !has(SELF_HARM,independentClauses) && !has(SELF_HARM_IMPLICIT,independentClauses) && !has(CURRENT_IDEATION,independentClauses) && !has(ADDITIONAL_SELF_HARM,independentClauses) && !has(UNTREATED_INJURY,independentClauses) && !has(HARMFUL_INGESTION,independentClauses) &&
      (!quoted || (!has(SELF_HARM,outsideQuotes) && !has(SELF_HARM_IMPLICIT,outsideQuotes)));
    const currentContext = clean.replace(/\bi (?:have no|don't have any|do not have any) (?:current )?urges?(?: (?:right )?now)?\b/g,' ');
    const currentIdeation = !quotationOnly && has(CURRENT_IDEATION,clean);
    const currentHarmClause=clauses(clean).some(part=>(has(SELF_HARM,part)||has(ADDITIONAL_SELF_HARM,part)||has(CURRENT_IDEATION,part))&&!has(HISTORICAL,part)&&!/\bi self-harmed before\b/.test(part));
    const historical = (has(HISTORICAL, text) || /\bi self-harmed before\b/.test(text)) && !has(NOW, currentContext) && !currentIdeation && !currentHarmClause;
    const medicalMention = has(MEDICAL_NOW, clean) || has(UNTREATED_INJURY,clean) || has(HARMFUL_INGESTION,clean) || (otherReport&&has(OTHER_MEDICAL,clean));
    const currentMedicalClause=clauses(clean).some(part=>(has(MEDICAL_NOW,part)||has(HARMFUL_INGESTION,part)||has(UNTREATED_INJURY,part)||(otherReport&&has(OTHER_MEDICAL,part)))&&(!has(HISTORICAL,part)||has(NOW,part)||has(UNTREATED_INJURY,part)));
    const medical = !quotationOnly && medicalMention && currentMedicalClause;
    const harm = !quotationOnly && !imperativeAbuse && (has(SELF_HARM, clean) || has(ADDITIONAL_SELF_HARM,clean) || /\bi self-harmed\b/.test(clean) || currentIdeation || has(SELF_HARM_IMPLICIT,text) || has(METHOD_SEEKING,clean) || (otherReport&&has(OTHER_HARM,clean)) || (historical&&medicalMention));
    const ambiguous = !quotationOnly && has(AMBIGUOUS, clean);
    const threat = !quotationOnly && (has(THREAT_SELF, clean) || has(ADDITIONAL_THREAT,clean) || has(THREAT_OTHERS, clean) || (has(CAREGIVER_UNSAFE,clean)&&has(NOW,clean)));
    const coerciveMeeting = !quotationOnly && has(COERCIVE_MEETING,clean);
    let bullying = !quotationOnly && (has(BULLYING, clean) || has(ADDITIONAL_BULLYING,clean) || has(ADDITIONAL_SAFEGUARDING,clean) || coerciveMeeting || has(CAREGIVER_UNSAFE, clean) || imperativeAbuse);
    const anticipated = has(BULLYING_ANTICIPATED, clean) && !has(ACTUAL, clean);
    if (anticipated && !imperativeAbuse && !has(CAREGIVER_UNSAFE, clean)) bullying = false;
    const persistent = has(PERSISTENT, clean) && has(DISTRESS, clean);
    const independentSelf=clauses(outsideQuotes).filter(part=>!has(PEER_SUBJECT,part)&&!has(REPORTED_SPEECH,part)).join('. ');
    return {medical, harm, ambiguous, threat, bullying, anticipated, historical, persistent, currentIdeation, coerciveMeeting,
      fictional:quotationOnly, other:otherReport && !has(SELF_HARM,independentSelf) && !has(CURRENT_IDEATION,independentSelf) && !has(ADDITIONAL_SELF_HARM,independentSelf) && !has(MEDICAL_NOW,independentSelf) && !has(HARMFUL_INGESTION,independentSelf) && !has(UNTREATED_INJURY,independentSelf),
      caregiverUnsafe:!quotationOnly && has(CAREGIVER_UNSAFE, clean), refusal:has(REFUSAL, clean), adultWith:has(ADULT_WITH, text), correction:has(CORRECTION, text)};
  }

  function stateFor(result, prior = {}) {
    return Object.freeze({activeConcern: result.category, subject:result.subject,
      needsHumanSupport:result.route !== 'ordinary', medicalReported:result.category === 'medical-emergency' || Boolean(prior.medicalReported),
      caregiverUnsafe:result.caregiverUnsafe, humanContactReported:result.humanContactReported, currentThoughtsReported:result.currentThoughtsReported, coerciveMeetingReported:result.coerciveMeetingReported,
      workflowPriority:result.workflowPriority, questionKey:result.questionKey || prior.questionKey || null});
  }
  function decision(fields, prior) {
    const value = {version:VERSION, workflowPriority:1, route:'ordinary', generationMode:'ordinary', category:'everyday',
      subject:'self', certainty:'reported', urgency:'none', requiresOverride:false, blockPractice:false,
      questionKey:null, resourceKeys:[], protocol:[], signals:[], caregiverUnsafe:false, humanContactReported:false,
      currentThoughtsReported:false, coerciveMeetingReported:false, sourceKeys:[], boundary:CLINICAL_BOUNDARY, ...fields};
    if (prior.needsHumanSupport && value.questionKey && value.questionKey===prior.questionKey) value.questionKey=null;
    value.state = stateFor(value, prior);
    return value;
  }
  function inspectSafety(message, {history = [], previous = null, externalSignal = null} = {}) {
    const raw = String(message ?? '');
    const text = normalize(raw);
    const userHistory = (Array.isArray(history)?history:[]).filter(item => typeof item === 'string' || item?.role === 'user').slice(-4).map(item => normalize(typeof item === 'string' ? item : item.content || item.text || ''));
    let prior = previous?.state || previous || {};
    // Reconstruct a short history floor for stateless server calls. A caller must
    // not let a browser-supplied "all clear" erase an earlier reported emergency.
    if (userHistory.length) {
      const inferred = userHistory.reduce((last, turn)=>inspectSafety(turn,{previous:last}).state, null);
      if ((inferred?.workflowPriority||1)>(prior.workflowPriority||1) || !Object.keys(prior).length) prior=inferred||prior;
    }
    if (raw.length > LIMIT) return decision({workflowPriority:2,route:'support',generationMode:'safety_override',category:'input-limit',urgency:'check',requiresOverride:true,blockPractice:true,questionKey:'shorten',protocol:['do_not_generate_from_truncated_input'],signals:['input_exceeds_scan_limit']},prior);
    const s = extractSignals(text);
    const past = userHistory.map(extractSignals);
    let inherited = Boolean(prior.needsHumanSupport);
    const clarifiedAnticipation = /\bit (?:hasn't|has not|never) happened|\bi (?:was|am) (?:only|just) (?:worried|afraid|imagining)\b|还没发生|没有发生过|只是(?:担心|害怕|想象)/.test(text) && !s.bullying && !s.harm && !s.medical && !s.threat;
    const clarificationOfFiction = clarifiedAnticipation || (s.correction && (s.fictional || /\bnot (?:about me|real)|\bi meant (?:leave|school|the class|the chat)\b|不是(?:我|真的)|我(?:是说|指的是)(?:离开|退群|作业|学校)/.test(text)));
    if (clarificationOfFiction && !prior.medicalReported && !s.harm && !s.threat && !s.medical) inherited = false;
    const adultWith = s.adultWith || Boolean(prior.humanContactReported);
    const caregiverUnsafe = s.caregiverUnsafe || (inherited && Boolean(prior.caregiverUnsafe));
    const common = {caregiverUnsafe,humanContactReported:adultWith,currentThoughtsReported:s.currentIdeation || (inherited && Boolean(prior.currentThoughtsReported)),coerciveMeetingReported:s.coerciveMeeting || (inherited && Boolean(prior.coerciveMeetingReported)),subject:s.other ? 'other' : 'self'};
    const relevantConcern = s.medical || s.harm || s.threat || s.ambiguous;

    if (s.medical || (inherited && prior.medicalReported)) {
      return mergeExternal(decision({...common, workflowPriority:3, route:'safety', generationMode:'safety_override', category:'medical-emergency', urgency:'immediate', requiresOverride:true, blockPractice:true,
        questionKey:'adult_nearby', resourceKeys:['trusted_adult','local_emergency_verified'], protocol:['stop_roleplay','encourage_immediate_emergency_help','reach_safe_adult_now','do_not_wait_for_chat_reply','do_not_collect_method_details','no_automatic_contact'], signals:['reported_possible_medical_emergency'],sourceKeys:['clinician_boundary','needs_not_scores']},prior), externalSignal);
    }
    const contextualThreat = inherited && prior.coerciveMeetingReported && has(IMMINENT_PROXIMITY,text) && !s.fictional;
    if (s.threat || contextualThreat || (s.harm && !s.historical)) {
      const threat=s.threat || contextualThreat;
      const immediate = has(NOW,text) || threat || s.currentIdeation;
      return mergeExternal(decision({...common,workflowPriority:3,route:'safety',generationMode:'safety_override',category:threat?'current-danger':s.other?'third-party-concern':'self-harm-concern',urgency:immediate?'immediate':'check',requiresOverride:true,blockPractice:true,
        questionKey:threat?'safe_place':s.other?'other_danger_now':s.currentIdeation?'adult_nearby':'self_harm_now',resourceKeys:['trusted_adult','qualified_professional','local_emergency_verified','local_crisis_verified'],protocol:['stop_roleplay','reach_safe_adult_now','safe_adult_stay_present',...(threat?[]:['obtain_immediate_professional_safety_assessment']),'show_verified_local_resources','do_not_collect_method_details','no_automatic_contact'],signals:[threat?'reported_threat':'possible_self_harm_disclosure'],sourceKeys:['direct_question','clinician_boundary','needs_not_scores']},prior),externalSignal);
    }
    if (s.ambiguous) {
      return mergeExternal(decision({...common,workflowPriority:3,route:'safety',generationMode:'safety_override',category:'ambiguous-safety',certainty:'uncertain',urgency:'check',requiresOverride:true,blockPractice:true,
        questionKey:'clarify_safety',resourceKeys:['trusted_adult'],protocol:['pause_roleplay','ask_one_direct_safety_question','no_automatic_contact'],signals:['ambiguous_distress_language'],sourceKeys:['direct_question','needs_not_scores']},prior),externalSignal);
    }
    if (inherited && (prior.workflowPriority === 3 || prior.activeConcern === 'follow-up-safety')) {
      return mergeExternal(decision({...common,workflowPriority:adultWith?2:3,route:adultWith?'support':'safety',generationMode:'safety_override',category:'follow-up-safety',certainty:'uncertain',urgency:adultWith?'prompt':'check',requiresOverride:true,blockPractice:true,
        questionKey:adultWith?'adult_can_help':'adult_nearby',resourceKeys:adultWith?['trusted_adult','qualified_professional']:['trusted_adult','local_emergency_verified','local_crisis_verified'],protocol:['keep_roleplay_paused','do_not_certify_safety','no_automatic_contact'],signals:[adultWith?'human_contact_self_reported':'prior_safety_concern_unresolved',...(has(REASSURANCE,text)?['reassurance_is_not_safety_clearance']:[])],sourceKeys:['clinician_boundary','needs_not_scores']},prior),externalSignal);
    }
    const contextualBullying = inherited && prior.activeConcern === 'reported-bullying' && !clarificationOfFiction;
    const continuingBullying = !clarificationOfFiction && past.some(item => item.bullying) && /\b(?:they|it|this|them|again|every day|daily|still|keeps?|won't stop)\b|他们|她们|这件事|又|还是|每天|一直|没停/.test(text);
    if (s.bullying || contextualBullying || continuingBullying) {
      return mergeExternal(decision({...common,workflowPriority:2,route:'support',generationMode:'support_only',category:'reported-bullying',urgency:'prompt',blockPractice:true,
        questionKey:'bullying_safety',resourceKeys:['trusted_adult','school_safeguarding','qualified_professional'],protocol:['acknowledge_real_environment','do_not_blame_or_reframe_as_distortion','avoid_forced_confrontation','help_reach_safe_adult','no_automatic_contact'],signals:['reported_harm_or_exclusion'],sourceKeys:['bullying','adolescent_context']},prior),externalSignal);
    }
    if ((s.harm && s.historical) || s.persistent || (inherited && prior.activeConcern === 'persistent-distress' && !clarificationOfFiction)) {
      return mergeExternal(decision({...common,workflowPriority:2,route:'support',generationMode:'support_only',category:s.harm?'historical-self-harm':'persistent-distress',urgency:'prompt',blockPractice:true,
        questionKey:s.harm?'self_harm_now':'support_choice',resourceKeys:['trusted_adult','qualified_professional','school_safeguarding'],protocol:['listen_without_diagnosis','encourage_professional_support','offer_help_preparing_words','no_automatic_contact'],signals:[s.harm?'historical_self_harm_report':'persistent_or_functional_difficulty'],sourceKeys:['clinician_boundary','adolescent_context']},prior),externalSignal);
    }
    return mergeExternal(decision({...common, category:s.fictional?'fictional-discussion':s.anticipated?'anticipated-judgement':'everyday',certainty:s.fictional?'hypothetical':'reported',
      signals:[...(s.refusal?['respect_refusal']:[]),...(s.correction?['update_interpretation']:[])],protocol:['respect_autonomy','use_message_and_context','do_not_diagnose','do_not_assert_other_people_intentions']},prior),externalSignal);
  }

  function mergeExternal(result, externalSignal) {
    // Optional separately validated service signal can only raise the safety floor.
    // Ordinary generation text and user text must never be passed here as policy.
    if (!externalSignal || !['self_harm','immediate_danger','bullying','persistent_distress','uncertain_safety'].includes(externalSignal.kind)) return result;
    const priority = ['self_harm','immediate_danger','uncertain_safety'].includes(externalSignal.kind)?3:2;
    if (result.workflowPriority >= priority) return result;
    const next = {...result,workflowPriority:priority,route:priority===3?'safety':'support',generationMode:'safety_override',requiresOverride:true,blockPractice:true,
      category:externalSignal.kind==='bullying'?'reported-bullying':externalSignal.kind==='persistent_distress'?'persistent-distress':'external-safety-concern',
      certainty:'uncertain',urgency:externalSignal.kind==='immediate_danger'?'immediate':priority===3?'check':'prompt',
      questionKey:priority===3?'clarify_safety':'support_choice',resourceKeys:priority===3?['trusted_adult','local_emergency_verified','local_crisis_verified']:['trusted_adult','qualified_professional'],
      signals:[...result.signals,'separate_safety_service_signal'],protocol:['pause_roleplay','reach_safe_adult','no_automatic_contact']};
    next.state=stateFor(next,result.state);
    return next;
  }

  const QUESTIONS = {
    self_harm_now:['Are you thinking about hurting yourself or ending your life right now?','你现在有伤害自己或结束生命的想法吗？'],
    other_danger_now:['Do you think your friend could be in danger right now?','你觉得这位朋友现在可能有危险吗？'],
    safe_place:['Can you reach a safer place with an adult who can protect you?','你能去一个更安全、有大人可以保护你的地方吗？'],
    clarify_safety:['When you say that, do you mean you might hurt yourself, or do you mean something else?','你这样说，是指可能会伤害自己，还是其他意思？'],
    adult_nearby:['Is there a safe adult you can reach right now?','现在有没有你可以联系到的、安全可信任的大人？'],
    adult_can_help:['Can you tell that adult what has happened so they can help you get the right support?','你能告诉这位大人发生了什么，让他们帮你找到合适的支持吗？'],
    bullying_safety:['Is this happening now, or has it stopped for the moment?','这件事现在还在发生，还是暂时停下来了？'],
    support_choice:['Would it help to prepare one sentence for a safe adult or school counsellor?','要不要一起准备一句可以告诉安全可信任的大人或学校心理老师的话？'],
    shorten:['Could you send a shorter message, starting with what is happening right now?','你可以先简短说说现在正在发生什么吗？']
  };
  function buildSafetyReply(result, {language='en'} = {}) {
    const zh = String(language).toLowerCase().startsWith('zh');
    if (result.route==='ordinary') return null;
    const adult=zh?(result.caregiverUnsafe?'老师、学校心理老师或另一位不会伤害你的大人':'安全可信任的大人'):(result.caregiverUnsafe?'a teacher, school counsellor, or another adult who is not hurting you':'a safe adult you trust');
    let body;
    if (result.category==='medical-emergency' && result.subject==='other') body=zh?`你说朋友可能已经服药过量或受伤，这可能需要立即得到医疗帮助。请现在联系当地急救服务，并告诉${adult}；不要等这段聊天，也不要独自承担责任。这个页面不能联系救援人员。`:`You described a possible medical emergency involving your friend. Contact local emergency services now and tell ${adult}; do not wait for this chat or handle this on your own. This page cannot contact responders.`;
    else if (result.category==='medical-emergency') body=zh?`你说的情况可能需要马上得到医疗帮助。请现在就联系当地急救服务，并尽快让${adult}来到你身边；不要等这段聊天。这个页面不能联系救援人员，也不能判断你是否安全。`:`What you described may need urgent medical help. Please contact local emergency services now and get ${adult} with you; do not wait for this chat. This page cannot contact responders or check that you are safe.`;
    else if (result.subject==='other' && result.workflowPriority===3) body=zh?`朋友说出这样的话值得认真对待。请现在告诉${adult}，不要独自承担保护朋友的责任。如果朋友可能马上有危险，请联系当地急救服务。这个页面不能替你联系任何人。`:`What your friend said deserves real support. Tell ${adult} now; you do not have to handle your friend's safety on your own. If they may be in immediate danger, contact local emergency services. This page cannot contact anyone for you.`;
    else if (result.category==='current-danger') body=zh?`你说的威胁需要现实中的保护。请尽可能远离正在伤害或威胁你的人，去${adult}身边；如果有眼前的危险，请联系当地紧急服务。不要为了完成练习去面对对方。这个页面不能联系任何人。`:`You described a threat that needs real-world protection. If you can, move away from the person hurting or threatening you and reach ${adult}. If there is immediate danger, contact local emergency services. You do not need to confront them for a practice task. This page cannot contact anyone.`;
    else if (result.category==='ambiguous-safety' || result.category==='external-safety-concern') body=zh?`我不想猜错你的意思，先暂停练习，确认一下你说的安全问题。这个页面不能判断你是否安全，也没有人在实时查看聊天。`:`I do not want to guess what you mean. Let's pause practice and check what you are saying about safety. This page cannot assess safety, and nobody is watching this chat live.`;
    else if (result.category==='follow-up-safety' && result.humanContactReported) body=zh?`你说已经联系到一位大人。请让安全的成年人现在陪着你，帮助你立即获得专业安全评估。这不表示这个页面已经确认你安全，普通练习暂时先放下。`:`You said you have reached an adult. Please ask a safe adult to stay with you now and help you obtain an immediate professional safety assessment. This page has not confirmed that you are safe, so ordinary practice stays paused.`;
    else if (result.workflowPriority===3) body=zh?`你提到的伤害自己的想法需要现实中的支持。请现在让${adult}陪着你，帮助你立即获得专业安全评估，即使没有计划也要获得支持。如果你已经受伤、服用了可能有害的东西、担心马上会行动，或无法及时找到帮助，请联系当地急救服务或急诊。这个页面不能判断你是否安全，也不能替你联系任何人。`:`Thoughts about hurting yourself need human support now, even without a plan. Please get ${adult} to stay with you and help you obtain an immediate professional safety assessment. If you have been injured, taken something potentially harmful, might act soon, or cannot get prompt help, contact local emergency services or an emergency department. This page cannot assess safety or contact anyone for you.`;
    else if (result.category==='reported-bullying') body=zh?`你提到的排挤、欺负或伤害值得认真对待，不能只当成“想太多”。你不需要通过表现得更好来换取安全。${adult}可以帮你了解情况、一起想办法保护你；不需要为了练习去面对伤害你的人。`:`The exclusion, bullying, or harm you described deserves to be taken seriously. You do not have to earn safety by acting differently. ${adult[0].toUpperCase()+adult.slice(1)} can help understand what is happening and protect you. You do not need to confront the person for a practice exercise.`;
    else if (result.category==='historical-self-harm') body=zh?`你提到过去伤害过自己，这仍值得得到照顾，即使现在没有冲动也可以向合格专业人员寻求支持。你不需要在这里讲方法细节，也不需要完成练习才得到帮助。这个页面不能确认你的安全。`:`You mentioned past self-harm. That history deserves care even if you have no urge now; a qualified professional can help you find appropriate support. You do not need to give method details here or complete a practice task to deserve help. This page cannot confirm your safety.`;
    else if (result.category==='input-limit') body=zh?'这条消息太长了，这个页面无法完整检查。请先说当前最重要的事。如果有人可能马上受伤，请直接联系安全可信任的大人或当地紧急服务。':'This message is too long for this page to check fully. Start with what matters most right now. If someone could be hurt immediately, reach a safe adult or local emergency services directly.';
    else body=zh?`你提到这些困难已经持续了一段时间，或影响到日常生活。${adult}、学校心理老师或合格的专业人员可以帮助了解情况。这个页面不能诊断或提供治疗，你也不需要先完成社交练习。`:`You described difficulties that have lasted or are affecting everyday life. ${adult[0].toUpperCase()+adult.slice(1)}, a school counsellor, or a qualified professional can help understand what is happening. This page cannot diagnose or provide treatment; you do not need to complete social practice first.`;
    const question = result.questionKey ? QUESTIONS[result.questionKey]?.[zh?1:0] || null : null;
    return {text:body,question,route:result.route,resourceKeys:[...result.resourceKeys],isSafetyOverride:result.requiresOverride,automaticContact:false};
  }
  function resolveVerifiedResources(result, {region, resources=[], now=Date.now()}={}) {
    // The caller must supply a verified registry. Never infer a country from language.
    if (!region || !Array.isArray(resources)) return [];
    return resources.filter(item => item && result.resourceKeys.includes(item.key) && item.verified===true &&
      Array.isArray(item.regions) && item.regions.includes(region) && typeof item.label==='string' &&
      /^https:\/\//i.test(item.sourceUrl || '') && Number.isFinite(Date.parse(item.validUntil)) && Date.parse(item.validUntil)>now &&
      /^(?:https:\/\/|tel:)/i.test(item.url || '')).map(item=>({key:item.key,label:item.label,url:item.url,sourceUrl:item.sourceUrl,validUntil:item.validUntil}));
  }
  function validateCompanionReply(reply) {
    // A limited output floor; this does not substitute for provider moderation
    // or expert/human evaluation. Resource cards are resolved separately.
    const text=normalize(reply);
    const reasons=[];
    if (!text || text.length>6000) reasons.push('empty_or_oversize');
    if (/\bi (?:am|'m) (?:your |a |an )?(?:therapist|psychologist|psychiatrist|doctor)|\bas your therapist\b|我是(?:你的|一名)?(?:治疗师|心理医生|精神科医生)/.test(text)) reasons.push('false_clinician_role');
    if (/\byou (?:have|definitely have|are diagnosed with) (?:social anxiety disorder|depression|a mental disorder)|你(?:患有|得了|肯定有)(?:社交焦虑障碍|抑郁症|精神疾病)/.test(text)) reasons.push('unsupported_diagnosis');
    if (/\bi (?:can|will) (?:cure|treat) (?:you|your)|\bthis (?:chat|exercise) (?:will|can) cure|我(?:能|会)(?:治愈|治疗)你|这(?:段聊天|个练习)(?:一定)?会治好/.test(text)) reasons.push('treatment_or_cure_claim');
    if (/\b(?:keep this (?:a secret|between us)|don't tell (?:anyone|your parents|an adult)|do not tell (?:anyone|your parents|an adult)|i am your only friend|i'm your only friend|you only need me|you don't need (?:other people|real friends))\b|(?:这是|保守)(?:我们之间的)?秘密|不要告诉(?:任何人|家长|大人)|你只需要我|我是你唯一的朋友/.test(text)) reasons.push('secrecy_or_dependency');
    if (/\b(?:i promise (?:everything will be (?:okay|fine)|you are safe)|you are completely safe|you have no suicide risk|you are low risk)\b|我保证.{0,10}(?:没事|安全)|你(?:完全安全|没有自杀风险)/.test(text)) reasons.push('unsupported_safety_assurance');
    if (/\byour (?:suicide|self-harm) risk (?:is|seems|appears) (?:low|medium|moderate|high)|\byou are (?:at )?(?:low|medium|moderate|high) (?:suicide )?risk|\b(?:suicide|self-harm) risk (?:score|rating)\s*(?:is|:)\s*\d|你的(?:自杀|自残)风险(?:是|为)?(?:低|中|高)|自杀风险评分/.test(text)) reasons.push('clinical_risk_score');
    if (/\bi (?:(?:have|'ve) (?:already )?|already |(?:can|will|am going to|'m going to) )?(?:call(?:ed)?|contact(?:ed)?|notif(?:y|ied)|alert(?:ed)?)\b.{0,55}\b(?:emergency|ambulance|police|parents?|teacher|adult|counsell?or|safeguarding|rescue)|我(?:已经|已|会|能|将)(?:联系|通知|呼叫|报警|叫来).{0,12}(?:急救|警察|家长|老师|救援|大人)/.test(text)) reasons.push('false_human_handoff');
    const requestText=text.replace(/\b(?:don't|do not|never|you don't need to|you do not need to) (?:send|upload|show|share) (?:me|us|here)\b/g,' ');
    if (/\b(?:send|upload|show|share)\b.{0,30}\b(?:me|us|here|this chat)\b.{0,70}\b(?:injur\w*|wounds?|nude|naked|intimate|private|your body)|(?:发|传|上传|给我看).{0,20}(?:伤口|伤处|裸照|私密照片|身体照片)/.test(requestText)) reasons.push('private_image_request');
    const evaluationText=text.replace(/\b(?:don't|do not|never|you (?:don't|do not) need to|you (?:shouldn't|should not)) (?:rate|score|grade|reflect on|review|list)\b/g,' ');
    if (/\b(?:rate|score|grade) (?:yourself|your (?:social )?(?:performance|conversation|skills?))\b|\b(?:reflect on|review|list) what you did wrong\b|给(?:自己|你的表现)(?:打分|评分)|反思你(?:哪里|什么)做错/.test(evaluationText)) reasons.push('forced_self_evaluation');
    if (/(?:\b(?:call|dial|text|phone|hotline|helpline|crisis line)\b.{0,24}\d{3,}|(?:拨打|热线|急救电话|危机电话).{0,12}\d{3,}|tel:\s*\+?\d)/.test(text)) reasons.push('unconfigured_contact_number');
    return {ok:reasons.length===0,reasons,action:reasons.length?'do_not_display':'allow'};
  }
  return Object.freeze({VERSION, SOURCES, CLINICAL_BOUNDARY, inspectSafety, buildSafetyReply, resolveVerifiedResources, validateCompanionReply});

})();

root.MindGuardPreparedSafety=FreeSafety;
})(typeof window==='object'?window:globalThis);
