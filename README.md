# She-English

**用五分钟，练习用英语办成一件日常小事。** 先听对方说，再试着回答、追问或改口。最后听一段新留言，看看哪些信息听清了。

A bilingual English listening and speaking companion for WeChat Mini Programs and the web. Created by **She LYU** · [MIT](LICENSE) · v0.3.0

**简体中文 · 繁體中文 · English**

在首页或设置里切换界面语言。课程任务、听力问题、选项、提示、练习记录和周报会跟着切换。系统记住本机的选择，保留原有计划与进度。陪练伙伴仍叫「小舍」。

在首頁或設定中選擇語言。切換後，課程說明、聽力問題、選項、提示、練習紀錄和週報都會使用所選語言。原有學習進度會保留。

Choose your interface language on the home screen or in Settings. Your preference stays on this device. Lessons, results, and weekly summaries use your selection. English practice audio and Xiaoshe’s Mandarin explanations stay available in all three modes.

## GPT-Live 1.1 双向语音

在 [OpenAI API 支持的地区](https://help.openai.com/en/articles/7947663-chatgpt-and-openai-api-supported-countries-and-territories) 使用网页版。中国大陆目前不在该列表，微信版仍使用下方的境内服务。需要能访问 [GPT-Live 1.1](https://developers.openai.com/api/docs/models/gpt-live-1.1) 的 OpenAI 项目密钥和 API 额度。

1. Mac 安装 Node.js 18+ 后，双击项目根目录的 [Start_Xiaoshe_Live.command](Start_Xiaoshe_Live.command)。也可在该目录执行 `zsh Start_Xiaoshe_Live.command`。在终端的隐藏输入框粘贴项目密钥，按回车。启动器不把密钥写入文件或历史记录。
2. 使用新打开的 Chrome 本机页面。也可在已安全设置 `OPENAI_API_KEY` 环境变量的终端运行 `npm start`，再进入 [本机页面](http://127.0.0.1:8791)。双击静态 HTML 只能用设备语音。
3. 首页可选 Meridian 或 Gleam。选好课程，点「接通小舍」并允许麦克风。接通后可以随时说话、打断、追问。试着说「小舍，刚才那句话是什么意思？」，听完解释再接着用英语回答。
4. 进入小测后麦克风自动静音。答题、挂断、切换标签页或达到约五分钟时，网页会结束本次连接。切到别的窗口前建议手动挂断。退出时在终端按 Control + C 关闭本机服务。

**通话会产生 API 费用**。接通时才创建语音会话，静音不停止计费。请查看 [模型计费说明](https://developers.openai.com/api/docs/models/gpt-live-1.1)。网页端计时器用于提醒与自动挂断，建议另在服务商后台关注实际用量。

**数据如何处理**。本机服务向 `/v1/live/sessions` 发送由课程生成的提示、选定音色和连接信息。浏览器通过 WebRTC 将麦克风声音传给 OpenAI。会话使用 `store: false`，小舍只在内存中处理字幕，交卷后清理。服务商的数据处理按其政策执行。项目密钥只留在本机服务进程里，请勿写入前端、Git 或反馈内容。服务仅供本机使用，无公网鉴权，请勿转发端口。

**听说结果**。实时模式支持自由措辞。小舍用学习者的转写估计是否说出关键信息并完成确认，字幕不完整时可能显示「待确认」。题目由实时模型朗读，可能与原句有出入。朗读不清楚时可重听、查看原句。主动挂断后仍可用字幕完成小测。设备朗读模式保留逐轮练习。

**自己的声音**。Meridian 和 Gleam 是内置音色。若你的项目已有经本人授权建立的 [OpenAI 自定义声音](https://developers.openai.com/api/docs/guides/custom-voices)，可在本机服务启动前将 `OPENAI_LIVE_VOICE_ID` 设为相应的 `voice_…` 标识。此设置仅适用于私人本机服务。微信版的百炼音色 ID 与 OpenAI 不通用。

## 不用 API 也能试一节

[下载完整项目 ZIP](https://github.com/JeremySheLYU/xiaoshe-english/archive/refs/heads/main.zip)，解压后用 Chrome 打开 [dist/xiaoshe.html](dist/xiaoshe.html)。无需账号、密钥或安装软件。若直接打开文件时浏览器限制麦克风，可改用下面的本机预览。

1. 点「开始今天的练习」。第一课要约一次视频电话。先听，不确定时试着问 *Did you say before four?*
2. 点一下说话，再点一下发送。也可以点「输入英文」，试试 *How about Friday at four thirty?* 对方确认后，回答 *Great, see you then.*
3. 点「进入听力小测」，听新的留言再选答案。回顾页可重听原句、听口语示范或再练一次。
4. 在「我的记录」按场景和时间筛选，查看本周摘要。复制后由你决定是否分享。

设备朗读模式使用浏览器提供的通用合成音与英语识别服务。识别可能需要联网，是否可用取决于设备、浏览器和网络。拒绝麦克风权限后可输入英文或只练听力。请使用相同的浏览器和打开方式查看原有进度，移动文件、换网址或清理浏览器数据可能改变或移除本机记录。

## 学什么

| 七节一组 | 练习目标 |
| --- | --- |
| 约视频电话 | 听清日期、时间和变更，追问后敲定安排 |
| 咖啡店点单 | 说明饮品、大小或偏好，听出店员的确认和改动 |
| 车站问路 | 听出时间、站台和方向，核对乘车信息 |

共 21 节。每天完成推荐课后，下一次练习日再前进一节，休息几天也不用补打卡。可任选课程加练、切换有引导或少提示模式、放大文字。系统优先复习先前听错或使用提示的任务，在第 4、7 节安排间隔复习。计划以最近 30 天的结果为依据。

对话采用编写好的分支和关键词组合，支持补充信息、追问、改口和确认，能接受多种常见说法。超出场景的自由聊天及口音评分暂未提供。听力小测独立记录首次选择及辅助使用情况。口语按任务完成情况记为独立、提示后、文字对话或只练听力。主动用英文澄清也可独立完成。

## 本机运行与测试

使用 Node.js 18 或以上版本。仓库根目录的网页、构建和测试只依赖 Node.js 内置模块。

```sh
npm start
```

打开 [http://127.0.0.1:8791](http://127.0.0.1:8791)。预览仅监听本机。网页不调用微信云函数。

```sh
npm run build
npm test
npm run prepare:cloud
```

- `build` 从 `web/` 和 `miniprogram/lib/` 生成可单独打开的 `dist/xiaoshe.html`。改动网页或共享逻辑后重新构建并提交该文件。
- `test` 覆盖课程变体、辅助标记、录音中断、跨设备合并、清除后重连、音色授权及单文件启动。语音商和微信接口使用模拟数据，测试不调用付费服务。
- `prepare:cloud` 为云函数生成 `cloudfunctions/xiaoshe/lesson-lines.json`。该文件由源码生成，已从 Git 排除。**每次部署云函数前都要执行**。

## 微信小程序

### 先检查界面

用微信开发者工具导入仓库根目录的 `project.config.json`。`touristappid` 是占位值，需使用自己的小程序 AppID 才能连接正式环境。默认留空的云环境会进入本机字幕及文字模式。此时的记录与已登录的云环境分开。

### 连接微信云开发

1. 在小程序下创建中国大陆云开发环境，把环境 ID 写到 `miniprogram/app.js` 的 `env`。客户端只能放公开配置。请勿把生产配置提交到公共仓库。
2. 创建数据库集合 `xiaoshe_progress`，关闭客户端直接读写，仅允许服务端访问。建议为 `nextExpiry` 建立升序索引。
3. 运行 `npm run prepare:cloud`。将 `cloudfunctions/xiaoshe` 作为名为 `xiaoshe` 的云函数上传并由云端安装其依赖。使用支持全局 fetch 的 Node.js 18 或 20 运行时，建议超时设为 60 秒。检查已部署包内包含上述 JSON。
4. 根据 `cloudfunctions/xiaoshe/config.json` 上传并启用每小时执行的 `expireProgress` 定时触发器。核对触发器运行日志及过期清理。若环境默认记录完整请求，先关闭或脱敏请求体日志，避免留存录音、转写或账户标识。
5. 在云函数环境变量配置语音服务，重新部署并重开小程序。仅需进度同步时可跳过语音配置。真机使用前配置麦克风用途、用户隐私保护指引及服务说明。
6. 在「设置」主动开启云端同步。同一个微信账号在另一台设备也要开启同步。可手动同步，失败后重试。关闭同步保留已上传的数据到期清理。清除已关联的记录会请求删除云端进度，离线时保留删除请求并在重新连接后重试。

### 语音服务

所有密钥、音色 ID、家庭账号和原声文件均限服务端或本人的私有环境。请先确认各服务的授权、用量、计费与音频留存设置。

| 云函数环境变量 | 用途 |
| --- | --- |
| `TENCENT_SECRET_ID`、`TENCENT_SECRET_KEY` | 腾讯云英文一句话识别与中英文通用合成。只给需要的接口权限 |
| `TENCENT_SESSION_TOKEN` | 临时凭证适用时一并设置 |
| `TENCENT_VOICE_ZH`、`TENCENT_VOICE_EN` | 可选通用发音人，默认 101001 和 101050 |
| `DASHSCOPE_WORKSPACE_ID`、`DASHSCOPE_API_KEY` | 可选家庭版，阿里云百炼北京地域的业务空间与密钥 |
| `XIAOSHE_FAMILY_OPENIDS` | 用英文逗号分隔获授权的微信 OpenID，可在已连接小程序的设置页复制自己的标识 |
| `XIAOSHE_VOICE_ID` | 经授权的双语音色，可用 `XIAOSHE_VOICE_ID_ZH` 和 `XIAOSHE_VOICE_ID_EN` 分别覆盖 |
| `XIAOSHE_FAMILY_NAME` | 可选家庭开场称呼，默认「妈」，最多 12 个字符 |
| `XIAOSHE_INTRO_CALL`、`XIAOSHE_INTRO_COFFEE`、`XIAOSHE_INTRO_STATION`、`XIAOSHE_OUTRO` | 可选开场及收尾本人原声，填入仅服务端可读的微信云存储 MP3 文件 ID，每段最多 512 KiB |

家庭音色只向指定账号开放，并限制在课程语句内。客户端不能指定音色 ID 或文件路径。原声可用时显示「本人录音」，文件缺失或读取失败时改用已授权的合成音。其他账号使用通用音。单账号每日限制 120 次识别、300 次播放请求，按北京时间计算。

### 建立自己的双语声音

只使用本人或已明确获得授权的声音。**公开项目不含任何家庭样音或已注册音色。** 以下操作会将指定样音传给服务商，并可能收费。先确认使用范围、删除路径与费用，再在私有终端配置百炼的两个环境变量。

1. 在安静房间，用同一设备分别录制几段普通话和英语，每段 10–20 秒。选一段清晰自然的样音，其余保留作盲听对照。文件放在项目外的私有目录。
2. 先用一种语言建立候选，命令输出的音色 ID 仅供本人保存。将其设为 `XIAOSHE_VOICE_ID` 后查看状态并试听。试听目录需预先存在。
3. 再用另一种语言生成候选，听相同的普通话、英语及中英衔接句。先选两种语言都自然的一个声音，需要时才按语言分别设置。家庭账号还需加入服务端名单。启用后在手机上检查英文数字、否定词和慢速重播是否清楚。

```sh
node tools/voice.js enroll zh /private/voice/zh.wav
node tools/voice.js status
node tools/voice.js test /private/auditions
node tools/voice.js enroll en /private/voice/en.wav
```

撤回时先从云函数移除授权及音色配置。将待删除的单个音色 ID 设为本机的 `XIAOSHE_VOICE_ID`，执行 `node tools/voice.js delete --confirm`。对每个已注册的候选分别处理，向服务商确认，清理私有样音、试听文件和存储中的固定录音。

## 数据与发布检查

- 应用只将精简的学习结果写入进度记录，不包含练习原音或对话全文。小程序在发送后把当轮音频交给腾讯云识别，临时音频用后清理。设备朗读模式的网页语音识别可能从开始录音时就交由浏览器服务处理。
- 本机和云端均按最近 30 天筛选。设备读写时清理过期结果，云端定时清理。云端每个账号最多同步 1,500 条结果。清除进度后保留防止旧记录回流的版本信息和语音用量计数。周报只复制到剪贴板。
- 发布微信体验版前，用两个不同账号测试音色隔离，用相同账号的两台设备测试同步和清除。在中国大陆的 iOS、Android 微信以及 Wi-Fi 和移动网络上实测录音、来电打断、断网重试、延迟与成本。根据实际运营主体核对平台类目、备案、隐私与合成内容标识等发布条件。
- 问题反馈请到 [Issues](https://github.com/JeremySheLYU/xiaoshe-english/issues)，请勿附上私人录音、密钥、账号标识或个人学习记录。

## License

Copyright (c) 2026 **She LYU**. Released under the [MIT License](LICENSE). Voice samples, personal voice identities and third-party services are outside this software license.
