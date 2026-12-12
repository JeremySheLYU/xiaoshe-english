// All scene material is authored locally. A lesson and its steps can travel as JSON.
'use strict';

const scenes = [
  { id: 'call', title: '约视频电话', description: '听懂时间、改约和通话安排。' },
  { id: 'coffee', title: '咖啡店点单', description: '听懂店员提问，点到自己想喝的饮品。' },
  { id: 'station', title: '车站问路', description: '听懂站台、方向和换乘信息。' }
];

function option(en, zh, ...patterns) {
  return { en, zh, patterns };
}

// Each option can accept several forms. Multiple patterns mean the information
// may arrive over two turns, as in "Friday" followed by "four thirty".
const banks = {
  appointment: [
    option('Friday at four thirty', '周五下午四点半', 'fri(?:day)?', '(?:4|16|four|sixteen) (?:30|thirty)|half (?:past|after) (?:four|4)'),
    option('Tuesday at three thirty', '周二下午三点半', 'tue(?:sday)?', '(?:3|15|three|fifteen) (?:30|thirty)|half (?:past|after) (?:three|3)')
  ],
  day: [option('Saturday', '周六', 'sat(?:urday)?'), option('Sunday', '周日', 'sun(?:day)?')],
  app: [option('WeChat', '微信', 'we ?chat'), option('Zoom', 'Zoom', 'zoom')],
  length: [option('fifteen minutes', '十五分钟', '(?:15|fifteen)(?: minutes?)?'), option('twenty minutes', '二十分钟', '(?:20|twenty)(?: minutes?)?')],
  contact: [option('a text message', '一条文字消息', 'text(?:ing)?|message|sms'), option('an email', '一封邮件', 'e ?mail')],
  time: [option('ten past nine', '九点十分', '(?:ten|10) (?:past|after) (?:nine|9)|(?:9|nine) (?:10|ten)'), option('quarter past eight', '八点一刻', '(?:quarter|15|fifteen) (?:past|after) (?:eight|8)|(?:8|eight) (?:15|fifteen)')],
  person: [option('Anna', '安娜', 'anna|ana'), option('Ben', '本', 'ben|benjamin')],
  drink: [option('a latte', '拿铁', 'lattes?'), option('a cappuccino', '卡布奇诺', 'cappuccinos?')],
  milk: [option('oat milk', '燕麦奶', 'oats?(?: milk)?'), option('soy milk', '豆奶', 'soy(?:a)?(?: milk)?')],
  size: [option('a small', '小杯', 'small|little'), option('a large', '大杯', 'large|big')],
  temp: [option('iced', '冰的', 'ice(?:d)?|cold'), option('hot', '热的', 'hot|warm')],
  place: [option('to go', '外带', 'to go|take ?away|take ?out|carry ?out'), option('for here', '堂食', 'for here|eat in|dine in|stay(?:ing)?|have it here')],
  sweet: [option('no sugar', '无糖', 'no sugar|without (?:any )?sugar|sugar ?free|unsweetened'), option('half sugar', '半糖', 'half(?: the)? (?:amount of )?sugar|half (?:as )?sweet')],
  pickup: [option('the side counter', '侧面的柜台', 'side(?: counter)?'), option('the window', '取餐窗口', 'window')],
  platform: [option('platform three', '三号站台', '(?:three|3)(?:rd)?|third'), option('platform five', '五号站台', '(?:five|5)(?:th)?|fifth')],
  direction: [option('eastbound', '往东的方向', 'east(?:bound| bound|wards?)?'), option('westbound', '往西的方向', 'west(?:bound| bound|wards?)?')],
  line: [option('the green line', '绿线', 'green'), option('the blue line', '蓝线', 'blue')],
  exit: [option('exit B', 'B 出口', 'exit bee|(?:exit )?b'), option('exit D', 'D 出口', 'exit dee|(?:exit )?d')],
  level: [option('upstairs', '楼上', 'upstairs|up(?: one (?:floor|level))?|upper (?:floor|level)'), option('downstairs', '楼下', 'downstairs|down(?: one (?:floor|level))?|lower (?:floor|level)')],
  stop: [option('Oak Street', '橡树街站', 'oak(?: street)?'), option('Park Road', '公园路站', 'park(?: road)?')],
  service: [option('the local train', '普通慢车', 'local|slow train|all stops'), option('the express train', '快车', 'express|fast train')]
};

const itinerary = {
  call: ['appointment', 'day', 'app', 'length', 'contact', 'time', 'person'],
  coffee: ['drink', 'milk', 'size', 'temp', 'place', 'sweet', 'pickup'],
  station: ['platform', 'direction', 'line', 'exit', 'level', 'stop', 'service']
};

// In the script, {a} is the learner's target and {b} the contrasting option.
// Chinese text uses the corresponding Chinese terms. The challenge partner
// speaks more naturally while keeping the same practical task.
const scripts = {
  appointment: {
    title: '听清日期和时间', goal: '你只有{a}有空。请和对方约一次视频电话，并在最后确认。',
    model: 'How about {a}?', hint: 'How about…?', tip: 'after four 表示四点以后。说日期加时间，双方更容易约准。',
    confirm: 'Great, {a} works for me. Shall we put that in the calendar?'
  },
  day: {
    title: '改约周末', goal: '原来的通话取消了。你只在{a}有空，请换到那一天。',
    easy: 'Our call is off today. Can you do {b}, or would {a} be better?',
    hard: 'Something came up today. I could squeeze you in on {b}, though {a} is still wide open. What works?',
    zh: '对方今天有事，在问周末改到哪一天。', help: 'Either {b} or {a} works for me. Which day works for you?',
    model: 'Could we move it to {a}?', hint: 'Could we move it to…?', tip: 'move it to 后面可以直接说新的日期。'
  },
  app: {
    title: '商量通话方式', goal: '你今天只能用{a}。请告诉对方用哪个软件视频。',
    easy: 'Do you want to call on {b} or {a}?', hard: 'I usually use {b}, but I have {a} on my phone too. Where should I call you?',
    zh: '对方在问用哪个软件打电话。', help: 'I can use either app. Which app should we use?',
    model: 'Can we use {a} for the call?', hint: 'Can we use…?', tip: 'on WeChat 和 on Zoom 都可以说明通话平台。'
  },
  length: {
    title: '约定通话时长', goal: '你只有{a}可以聊天。请说清楚你能聊多久。',
    easy: 'I have {b}, maybe longer. How much time do you have?', hard: 'I blocked out {b} for us, but if you have a different window, tell me how long you can stay.',
    zh: '对方说了自己的安排，正在问你有多少时间。', help: 'How many minutes can you talk?',
    model: 'I can talk for {a}.', hint: 'I can talk for…', tip: 'for 加一段时间，描述一件事能持续多久。'
  },
  contact: {
    title: '约好怎样发提醒', goal: '你希望以{a}的形式收到通话提醒，请告诉对方。',
    easy: 'Should I send {b} or {a} before the call?', hard: 'When the meeting is about to start, would you rather get {b}, or should I send {a} instead?',
    zh: '对方想知道该用什么方式提醒你。', help: 'How should I remind you?',
    model: 'Please send me {a}.', hint: 'Please send me…', tip: '可以说 send me a text 或 email me。'
  },
  time: {
    title: '辨认钟点表达', goal: '你的日历上写着{a}。请听对方核对并说出正确钟点。',
    easy: 'I wrote down {b}. Is that the time in your calendar?', hard: 'My calendar says {b}, but I think I copied the wrong time. What does yours say?',
    zh: '对方手里写的钟点可能有误，请说你看到的。', help: 'What time did you write down for the call?',
    model: 'My calendar says {a}.', hint: 'My calendar says…', tip: 'ten past nine 是九点十分；quarter past eight 是八点一刻。'
  },
  person: {
    title: '邀请第三位通话人', goal: '这次要请{a}也加入。听清对方的问题，告诉对方要邀请谁。',
    easy: 'I can invite someone else. Should I ask {b} or {a}?', hard: 'I was going to invite {b}, but I might have the wrong person. Who else should be on the call?',
    zh: '对方在核对要邀请的人。', help: 'Who should join us on the call?',
    model: 'Could you invite {a}, please?', hint: 'Could you invite…?', tip: 'invite 后面可以直接接人名。'
  },
  drink: {
    title: '点一杯喜欢的咖啡', goal: '你想点{a}。听店员介绍后，说出你的选择，再确认订单。',
    easy: 'Welcome! Today we have {b} and {a}. What can I get you?', hard: 'Our special is {b}, but I can make you {a} as well. What do you feel like?',
    zh: '店员介绍了两种饮品，请选你想喝的。', help: 'Which coffee would you like?',
    model: 'Could I have {a}, please?', hint: 'Could I have…?', tip: '点单可以说 Could I have…? 或 I’d like…。'
  },
  milk: {
    title: '选择替换的奶', goal: '你想把牛奶换成{a}，请告诉店员。',
    easy: 'We have {b} and {a}. Which milk would you like?', hard: 'We just restocked {b}, and there’s also {a} if you prefer. What should I use?',
    zh: '店员在问你想加哪一种奶。', help: 'Which kind of milk should I use?',
    model: 'Could you make it with {a}?', hint: 'Could you make it with…?', tip: 'with oat milk 或 with soy milk 可以说明替换用奶。'
  },
  size: {
    title: '听懂杯型', goal: '你想要{a}饮品，请选择杯型。',
    easy: 'Would you like {b} or {a}?', hard: 'The menu shows the price for {b}, but {a} is available too. What size should I pour?',
    zh: '店员正在问饮品的杯型。', help: 'Which size would you like?',
    model: 'I’ll have {a}, please.', hint: 'I’ll have…', tip: '用 A small, please 等短句也能点清楚。'
  },
  temp: {
    title: '选择冷热', goal: '今天你想喝{a}咖啡，请说明冷热。',
    easy: 'Would you like that {b} or {a}?', hard: 'Most people order this one {b}, but we can serve it {a}, too. How would you like yours?',
    zh: '店员想确认饮品的温度。', help: 'Would you like your coffee hot or cold?',
    model: 'I’d like it {a}, please.', hint: 'I’d like it…', tip: '点冰咖啡可以说 iced 或 cold。'
  },
  place: {
    title: '堂食还是外带', goal: '你决定{a}。请听清店员的问题，说明在哪里喝。',
    easy: 'Is that {b} or {a}?', hard: 'Before I choose the cup, could you tell me if that’s {b} or {a}?',
    zh: '店员需要知道你会在店里喝还是带出去。', help: 'Will you drink it here or take it away?',
    model: 'That’s {a}, please.', hint: 'That’s…', tip: '店员问 For here or to go? 时，可以只回答其中一种。'
  },
  sweet: {
    title: '调整甜度', goal: '你的饮料要{a}。请和店员核对甜度。',
    easy: 'I can do {b} or {a}. How sweet would you like it?', hard: 'We normally add syrup. I can change that to {b} or {a}. What would you prefer?',
    zh: '店员可以调整加糖的量，请说明你的偏好。', help: 'How much sugar would you like?',
    model: 'I’d like {a}, please.', hint: 'I’d like…', tip: 'no sugar 与 half sugar 分别表示无糖和半糖。'
  },
  pickup: {
    title: '找到取餐位置', goal: '你点的是咖啡。听完店员的指引，向对方确认该去哪儿取。',
    easy: 'Food is at {b}. You can pick up your coffee at {a}. Where will you go?', hard: 'People collecting sandwiches can head to {b}, but for your coffee, make your way to {a}. Where will you pick it up?',
    zh: '食物和咖啡的取餐地点不同，请听咖啡在哪里取。', help: 'Your coffee will be ready at {a}. Where will you go?',
    model: 'I’ll pick up my coffee at {a}.', hint: 'I’ll pick it up at…', tip: 'pick up 在这里表示取走已经做好的饮品。'
  },
  platform: {
    title: '找到出发站台', goal: '你要搭去湖边的列车。听站务员说完，和他核对站台号。',
    easy: 'The city train leaves from {b}. For the lake, go to {a}. Which platform do you need?', hard: 'Although the city train still departs from {b}, passengers heading for the lake should use {a} today. Which one will you use?',
    zh: '市区和湖边是不同目的地，留意去湖边的站台号。', help: 'For the lake, use {a}. Which platform is that?',
    model: 'So I need {a}, right?', hint: 'So I need platform…', tip: '听见 platform 时，可以特别留意后面的数字。'
  },
  direction: {
    title: '选对行车方向', goal: '你要去博物馆，请听两趟车的方向并核对该坐哪一趟。',
    easy: 'The {b} train goes to the park. For the museum, travel {a}. Which way are you going?', hard: 'If you take a train heading {b}, you’ll get to the park. To reach the museum instead, you need to go {a}. Which direction is that?',
    zh: '听方向和目的地的对应关系。', help: 'The museum is {a}. Which direction do you need?',
    model: 'I need to go {a}.', hint: 'I need to go…', tip: 'eastbound 和 westbound 是向东和向西行驶。'
  },
  line: {
    title: '听清换乘线路', goal: '你要去图书馆，请听在哪条线换乘。',
    easy: 'Take {b} to Central, then change to {a} for the library. Which line will you change to?', hard: 'Stay on {b} until Central. From there, the library is a couple of stops away on {a}. Which line do you need after Central?',
    zh: '请听到达中央站之后要换的线路。', help: 'Change to {a} at Central. Which line will you change to?',
    model: 'I change to {a} at Central.', hint: 'I change to the…', tip: 'change to 表示换乘，后面接线路。'
  },
  exit: {
    title: '选对出站口', goal: '你要去医院，请听哪个出口离医院近。',
    easy: 'Use {b} for the school. For the hospital, use {a}. Which exit is yours?', hard: 'The school is just outside {b}. If it’s the hospital you’re looking for, head for {a}. Which one will you take?',
    zh: '学校和医院对应不同出口。', help: 'For the hospital, take {a}. Which exit will you use?',
    model: 'I’ll take {a} for the hospital.', hint: 'I’ll take exit…', tip: 'exit 后的字母表示出口，听不清可以请对方再说一次。'
  },
  level: {
    title: '听指引找售票处', goal: '你想去人工售票处，请听要上楼还是下楼。',
    easy: 'The machines are {b}. The ticket office is {a}. Which way do you go for the office?', hard: 'You can use the machines {b}, but to speak with someone at the ticket office, you’ll need to go {a}. Where will you go?',
    zh: '售票机和人工售票处在不同楼层。', help: 'The staffed ticket office is {a}. Which way will you go?',
    model: 'I’ll go {a} to the ticket office.', hint: 'I’ll go…', tip: 'upstairs 是楼上，downstairs 是楼下。'
  },
  stop: {
    title: '听清下车站名', goal: '你要去市场，请听下一站和你该下的站有什么区别。',
    easy: 'The next stop is {b}. Get off at {a} for the market. Where will you get off?', hard: 'We’re pulling into {b} now. Stay on for the market and get off at {a}. Which stop will you wait for?',
    zh: '下一站和去市场要下的站可能不同。', help: 'Get off at {a} for the market. What is your stop?',
    model: 'I’ll get off at {a}.', hint: 'I’ll get off at…', tip: 'get off at 后面可以接下车站名。'
  },
  service: {
    title: '分清慢车与快车', goal: '你要到河畔站。听清两种车的停站信息，选一趟能到的。',
    easy: 'Today {b} skips Riverside. Take {a} to get there. Which train will you take?', hard: 'Riverside is on a different timetable today. Since {b} is skipping it, catch {a} instead. Which one works for your trip?',
    zh: '有一趟车今天不停河畔站，请听该坐哪一种。', help: 'Only {a} stops at Riverside today. Which train do you need?',
    model: 'I’ll take {a} to Riverside.', hint: 'I’ll take the…', tip: 'skip a stop 表示这班车会直接开过该站。'
  }
};

function quiz(en, zh, choices, answer, explanation) {
  return { en, zh, choices, answer, explanation };
}

const quizzes = {
  call: [
    quiz('Our call was at two, but we’ve moved it to half past three.', '现在几点通话？', ['2:00', '2:30', '3:30'], 2, 'moved it to half past three 表示现已改到三点半。'),
    quiz('I’m busy this Sunday. Let’s talk the following Monday instead.', '最后约在哪一天？', ['周日', '周一', '周二'], 1, 'the following Monday 是接下来的周一。'),
    quiz('The video link won’t open. I’ll ring your mobile instead.', '接下来怎样联系？', ['打手机', '发邮件', '打视频'], 0, 'ring your mobile 表示拨打手机。'),
    quiz('I have half an hour before lunch, but only ten minutes to talk.', '能聊多长时间？', ['半小时', '一小时', '十分钟'], 2, '午饭前有半小时，能用来聊天的只有十分钟。'),
    quiz('I sent a reminder by email yesterday. Today I’ll text you the link.', '今天怎么发链接？', ['发短信', '发邮件', '打电话'], 0, 'today I’ll text you 表示今天发短信。'),
    quiz('We can start at a quarter to six and talk for twenty minutes.', '通话几点开始？', ['6:15', '5:45', '6:20'], 1, 'a quarter to six 是差一刻六点，也就是五点四十五。'),
    quiz('Lily is already with me. Could you ask Sam to join our call?', '还需要邀请谁？', ['莉莉', '两个人', '萨姆'], 2, '莉莉已经到了，需要邀请的是 Sam。')
  ],
  coffee: [
    quiz('I ordered an espresso for me and a hot chocolate for my friend.', '朋友喝什么？', ['浓缩咖啡', '热巧克力', '茶'], 1, 'for my friend 前面的饮品是 hot chocolate。'),
    quiz('We’ve run out of soy milk, but we still have almond milk.', '店里还有哪种奶？', ['豆奶', '燕麦奶', '杏仁奶'], 2, 'run out of 是用完了，还能选 almond milk。'),
    quiz('A small costs three dollars. A medium is one dollar more.', '中杯多少钱？', ['4 美元', '3 美元', '1 美元'], 0, '中杯比三美元的小杯贵一美元。'),
    quiz('The tea is hot. The juice is cold, and I didn’t put ice in it.', '果汁有什么特点？', ['热的', '冰凉但没加冰块', '加了冰块'], 1, '果汁是冷的，didn’t put ice 表示没有放冰块。'),
    quiz('I’ll have my tea here, but please pack the sandwich to go.', '顾客想带走什么？', ['茶', '茶和三明治', '三明治'], 2, 'pack the sandwich to go 是将三明治打包带走。'),
    quiz('This tea comes without sugar. The honey is beside the cups.', '茶本身是什么甜度？', ['无糖', '半糖', '加了蜂蜜'], 0, 'without sugar 表示本身无糖，蜂蜜另放。'),
    quiz('Take your receipt now. When your drink is ready, we’ll call your name.', '怎么知道饮品做好了？', ['看收据时间', '留意店员叫名字', '看手机短信'], 1, 'we’ll call your name 表示店员会叫名字。')
  ],
  station: [
    quiz('The airport train used to leave from platform six. Today, use platform eight.', '今天去机场到几号站台？', ['八号', '六号', '十号'], 0, 'used to 说的是以前，今天用八号站台。'),
    quiz('The northbound service ends here. For the stadium take a southbound train.', '去体育场选哪个方向？', ['向北', '向南', '向西'], 1, 'for the stadium 后面说的是 southbound。'),
    quiz('Take the red line first. At City Hall, change to the yellow line.', '换乘之后坐哪条线？', ['红线', '蓝线', '黄线'], 2, 'change to the yellow line 表示换乘黄线。'),
    quiz('Exit A is closed. Use exit C if you’re going to the bookshop.', '去书店走哪个出口？', ['C 出口', 'A 出口', 'D 出口'], 0, 'A 出口关闭，去书店要走 C 出口。'),
    quiz('The lift is on your left. The stairs are past the gate on your right.', '电梯在哪里？', ['闸机右边', '左手边', '楼外'], 1, 'lift 是电梯，on your left 表示在左手边。'),
    quiz('After Hill Road comes Market Square. For the theatre, get off at Market Square.', '去剧院在哪站下？', ['山路站', '终点站', '集市广场站'], 2, '剧院对应 Market Square 站。'),
    quiz('The fast train leaves first, at ten. The slow one leaves at ten twenty.', '慢车几点开？', ['10:20', '10:00', '9:40'], 0, 'the slow one leaves at ten twenty 指慢车十点二十发车。')
  ]
};

function fill(line, a, b) {
  return line.replace(/\{a\}/g, a).replace(/\{b\}/g, b);
}

function phrase(en, zh, hint) {
  return { en, zh, hint };
}

function stepFor(course, key, phase, previous, extra = {}) {
  const state = { phase, turns: previous ? previous.turns + 1 : 0, seen: previous ? previous.seen.slice() : [] };
  return Object.assign({}, course.lines[key], { state, done: phase === 'done' }, extra);
}

function lesson(sceneId, day = 1, attempt = 0, guided = true) {
  if (!Object.prototype.hasOwnProperty.call(itinerary, sceneId)) throw new RangeError('Unknown scene');
  if (!Number.isInteger(day) || day < 1 || day > 7) throw new RangeError('Day must be 1–7');
  if (!Number.isInteger(attempt) || attempt < 0) throw new RangeError('Attempt must be a non-negative integer');

  const topic = itinerary[sceneId][day - 1];
  const pick = attempt % 2;
  const [a, b] = [banks[topic][pick], banks[topic][1 - pick]];
  const script = scripts[topic];
  const english = line => fill(line, a.en, b.en);
  const chinese = line => fill(line, a.zh, b.zh);
  const model = english(script.model);
  const hint = script.hint;
  const pronunciationHelp = '对方没有听清，请重说关键词，或听一次提示。';

  let initialEn = guided ? script.easy : script.hard;
  let initialZh = script.zh;
  let helpEn = script.help;
  let conflictEn = script.help;
  if (topic === 'appointment') {
    const range = pick ? 'Tuesday after three' : 'Friday after four';
    const alternative = pick ? 'Monday at two' : 'Thursday at two';
    initialEn = guided
      ? 'When can we have a video call? I’m free on ' + alternative + ', or ' + range + '.'
      : 'My calendar is pretty full, but I could do ' + alternative + '. Otherwise, I’m around on ' + range + '. What suits you?';
    initialZh = pick ? '对方周一两点或周二三点以后有空。' : '对方周四两点或周五四点以后有空。';
    helpEn = pick ? 'After three. Any time after three works on Tuesday. What time suits you?' : 'After four. Any time after four works on Friday. What time suits you?';
    conflictEn = 'Let’s check our calendars again. I can do ' + alternative + ', or ' + range + '. What day and time work for you?';
  }

  const confirmations = {
    call: 'Got it: {a}. Shall we go with that?',
    coffee: 'All right: {a}. Is that correct?',
    station: 'That’s right: {a}. Does that answer your question?'
  };
  const endings = {
    call: 'Great! Talk to you then.',
    coffee: 'Perfect. Thanks, and enjoy your coffee!',
    station: 'You’ve got it. Have a good trip!'
  };
  const success = { call: '你已经把通话安排说清楚了。', coffee: '你已经和店员核对了自己的需求。', station: '你已经听懂指引并向站务员核对了信息。' };
  const lines = {
    opening: phrase(english(initialEn), initialZh, hint),
    help: phrase(english(helpEn), initialZh, hint),
    conflict: phrase(english(conflictEn), '再核对一下任务卡和对方提供的信息，然后换个说法试试。', hint),
    unclear: phrase('Sorry, I didn’t catch that. Could you say it again?', pronunciationHelp, hint),
    partial: phrase('Thanks. Could you give me the day and the time together?', '你已经说对了一部分，请补上日期或时间。', hint),
    confirm: phrase(english(script.confirm || confirmations[sceneId]), chinese('对方听到的是{a}，请用英语确认，或者告诉对方需要修改。'), 'Yes, that’s right.'),
    confirmHelp: phrase(english('Let me repeat that: {a}. Is that right?'), chinese('对方再说了一遍：{a}。请确认。'), 'Yes, that works.'),
    confirmUnclear: phrase('Sorry, should I keep that or change it?', '对方在等你确认，可以说 yes 或 no，也可以重说安排。', 'Yes, that’s correct.'),
    revise: phrase(english(conflictEn), '好，那就重新核对。请把你想要的安排再说一次。', hint),
    done: phrase(endings[sceneId], success[sceneId] + '可以接着听一段新的留言。', '')
  };
  const result = {
    scene: sceneId, day, attempt, guided: Boolean(guided),
    title: script.title, goal: chinese(script.goal), model, tip: script.tip,
    quiz: quizzes[sceneId][(day - 1 + (attempt % 7) * 3) % 7],
    topic, target: a.patterns, foil: b.patterns, lines
  };
  result.opening = stepFor(result, 'opening', 'choose', null);
  return result;
}

function normalize(transcript) {
  return String(transcript || '').toLowerCase()
    .replace(/[’‘]/g, "'").replace(/(\d)[:.](\d{2})\b/g, '$1 $2')
    .replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function matches(pattern, text) {
  return new RegExp('\\b(?:' + pattern + ')\\b', 'i').test(text);
}

const clarify = /\b(?:did you (?:say|mean)|what did you (?:say|mean)|what do you mean|(?:say|repeat) (?:it |that |the .*? )?again|(?:can |could |would )?you (?:please )?(?:repeat|clarify|speak (?:more )?slowly)|one more time|a (?:little|bit) (?:more )?slowly|say (?:that|it) (?:more )?slowly|didn'?t (?:quite )?(?:hear|catch|understand)|come again|was that|pardon|which (?:one|day|platform|exit|line|way|time|train)|what (?:time|platform|day) (?:did you say|was that))\b/;
const agree = /\b(?:yes|yep|yeah|okay|ok|perfect|correct|great|confirmed|absolutely|certainly|exactly|sure|see you|talk to you|sounds good|(?:that(?:'s| is)|all) right|that works|works for me|got it|thank(?:s| you))\b/;
const reject = /\b(?:no|nope|wrong|(?:isn'?t|is not) (?:right|correct)|(?:doesn'?t|does not|won'?t|will not) work|change (?:it|that)|can(?:not|'t) (?:do|make))\b/;

function respond(course, step, transcript) {
  const prev = step.state;
  if (step.done || prev.phase === 'done') return step;
  const text = normalize(transcript);
  const confirming = prev.phase === 'confirm';
  function reply(key, phase, extra) {
    return stepFor(course, key, phase, prev, extra);
  }
  if (clarify.test(text) || /^(?:sorry|repeat|repeat please|again please|more slowly)$/.test(text)) {
    return reply(confirming ? 'confirmHelp' : 'help', prev.phase, { clarified: true });
  }

  // In a correction, evaluate the new positive proposal ("not X, but Y").
  let proposed = text;
  const pivot = text.split(/\b(?:but|instead (?:i|we)|i mean|actually)\b/);
  if (pivot.length > 1 && pivot[pivot.length - 1].trim()) proposed = pivot[pivot.length - 1].trim();
  const hits = course.target.map((pattern, index) => matches(pattern, proposed) ? index : -1).filter(i => i !== -1);
  const hasFoil = course.foil.some(pattern => matches(pattern, proposed));
  const negated = /\b(?:not|don'?t want|can'?t (?:do|make)|cannot (?:do|make)|anything but)\b/.test(proposed);
  const refusal = /^no\b/.test(proposed) && course.topic !== 'sweet';
  // Reject a contradictory weekday or clock even if one slot is correct.
  let appointmentConflict = false;
  if (course.topic === 'appointment') {
    const namedDays = proposed.match(/\b(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/g) || [];
    const mentionsClock = /\b(?:[0-9]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight)\b/.test(proposed);
    appointmentConflict = namedDays.some(day => !matches(course.target[0], day)) || (mentionsClock && !hits.includes(1));
  }
  if (confirming) {
    if ((reject.test(proposed) && !(course.topic === 'sweet' && hits.length)) || negated || hasFoil || appointmentConflict) {
      const next = reply('revise', 'choose');
      next.state.seen = [];
      return next;
    }
    if ((agree.test(proposed) || hits.length === course.target.length) && !refusal) return reply('done', 'done');
    return reply('confirmUnclear', 'confirm', { unclear: true });
  }

  if (hasFoil || appointmentConflict || negated || refusal) {
    const next = reply('conflict', 'choose');
    next.state.seen = [];
    return next;
  }
  if (!hits.length) return reply('unclear', 'choose', { unclear: true });
  const seen = Array.from(new Set(prev.seen.concat(hits)));
  const complete = seen.length === course.target.length;
  const next = reply(complete ? 'confirm' : 'partial', complete ? 'confirm' : 'choose');
  next.state.seen = seen;
  return next;
}

function voiceLines() {
  const en = new Set();
  const zh = new Set();
  scenes.forEach(scene => {
    for (let day = 1; day <= 7; day++) {
      for (let attempt = 0; attempt < 2; attempt++) {
        [true, false].forEach(guided => {
          const course = lesson(scene.id, day, attempt, guided);
          en.add(course.model);
          zh.add(course.goal);
          zh.add(course.tip);
          Object.values(course.lines).forEach(line => {
            en.add(line.en);
            zh.add(line.zh);
            if (line.hint) en.add(line.hint);
          });
        });
      }
    }
    quizzes[scene.id].forEach(item => {
      en.add(item.en);
      zh.add(item.zh);
      zh.add(item.explanation);
    });
  });
  return { en: Array.from(en), zh: Array.from(zh) };
}

module.exports = { scenes, lesson, respond, voiceLines };
