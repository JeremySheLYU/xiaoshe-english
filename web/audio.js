/* Browser demonstration using the device's speech voices and recognition service. */
(() => {
  "use strict";

  const MAX_TURN_MS = 45000;
  const FINALIZE_MS = 8000;
  const recognitionErrors = {
    "not-allowed": "没有麦克风权限。你可以在浏览器设置里允许录音，或输入英文回答。",
    "service-not-allowed": "此浏览器未开放语音识别。你可以输入英文回答。",
    "audio-capture": "没有可用的麦克风。请连接设备，或输入英文回答。",
    "language-not-supported": "当前设备的语音识别服务未提供英语。请使用文字回答。",
    "network": "浏览器连接不到语音识别服务。你可以重试，或输入英文回答。",
    "no-speech": "没有听清这句话。你可以再说一次，或输入英文回答。",
    "aborted": "录音中断了，请重新录音。"
  };

  function cancelled() {
    return new DOMException("语音操作已取消。", "AbortError");
  }

  function deviceVoice(synthesis, lang) {
    const language = lang === "zh" ? "zh" : "en";
    const voices = synthesis.getVoices().filter(voice => {
      const tag = voice.lang.toLowerCase().replace(/_/g, "-");
      return tag.split("-")[0] === language && !(language === "zh" && tag === "zh-hk");
    });
    const preferred = language === "zh" ? "zh-cn" : "en-us";
    const local = voices.filter(voice => voice.localService);
    const candidates = local.length ? local : voices;
    return candidates.find(voice => voice.lang.toLowerCase().replace(/_/g, "-") === preferred)
      || candidates[0];
  }

  window.createAudio = function createAudio({ state, onLimit, onInterrupt } = {}) {
    const synthesis = window.speechSynthesis;
    const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
    let status = "idle";
    let playback = null;
    let recording = null;
    let disposed = false;

    function setStatus(next) {
      if (status !== next) {
        status = next;
        if (state) state(next);
      }
    }

    function endPlayback(session, error) {
      if (playback !== session) return;
      playback = null;
      clearTimeout(session.timer);
      if (session.utterance) {
        session.utterance.onstart = session.utterance.onend = session.utterance.onerror = null;
      }
      if (error) synthesis.cancel();
      setStatus("idle");
      if (error) session.reject(error);
      else session.resolve();
    }

    function clearRecording(session) {
      recording = null;
      clearTimeout(session.startTimer);
      clearTimeout(session.limitTimer);
      clearTimeout(session.finalTimer);
      const recognizer = session.recognizer;
      recognizer.onstart = recognizer.onresult = recognizer.onerror = recognizer.onend = null;
      if (!session.ended) {
        try { recognizer.abort(); } catch { /* The browser may have already disconnected. */ }
      }
      setStatus("idle");
    }

    function failRecording(session, error, report = true) {
      if (recording !== session) return;
      clearRecording(session);
      if (!session.started) session.rejectStart(error);
      else if (session.rejectSubmit) session.rejectSubmit(error);
      else if (report && onInterrupt) onInterrupt(error.message);
    }

    function stop() {
      if (playback) endPlayback(playback, cancelled());
      if (recording) failRecording(recording, cancelled(), false);
    }

    async function play(lines) {
      if (disposed) throw cancelled();
      stop();
      if (!Array.isArray(lines)) throw new TypeError("缺少朗读内容。");
      const queue = lines.filter(line => line && typeof line.text === "string" && line.text.trim());
      if (!queue.length) return;
      if (!synthesis || !window.SpeechSynthesisUtterance) {
        throw new Error("当前浏览器无法朗读，请查看英文原句。");
      }
      return new Promise((resolve, reject) => {
        const session = { resolve, reject, index: 0, timer: 0, utterance: null };
        playback = session;
        setStatus("loading");
        function next() {
          if (playback !== session) return;
          clearTimeout(session.timer);
          if (session.index === queue.length) {
            endPlayback(session);
            return;
          }
          const line = queue[session.index++];
          try {
            const utterance = new window.SpeechSynthesisUtterance(line.text);
            session.utterance = utterance;
            utterance.lang = line.lang === "zh" ? "zh-CN" : "en-US";
            utterance.rate = line.extraSlow ? 0.62 : line.slow ? 0.78 : 1;
            const voice = deviceVoice(synthesis, line.lang);
            if (voice) utterance.voice = voice;
            utterance.onstart = () => {
              if (playback === session) setStatus("playing");
            };
            utterance.onend = () => {
              utterance.onstart = utterance.onend = utterance.onerror = null;
              next();
            };
            utterance.onerror = () => endPlayback(session, new Error("朗读失败，请检查设备语音或查看原句。"));
            // A broken device voice can fail to deliver an 'end' event.
            session.timer = setTimeout(() => endPlayback(session, new Error("朗读未能完成，请重试或查看原句。")),
              Math.max(18000, line.text.length * 300));
            synthesis.speak(utterance);
          } catch {
            endPlayback(session, new Error("无法播放这段语音，请查看英文原句。"));
          }
        }
        next();
      });
    }

    function finishSubmit(session) {
      const transcript = session.text.trim();
      if (!transcript) {
        failRecording(session, new Error(recognitionErrors["no-speech"]));
        return;
      }
      clearRecording(session);
      session.resolveSubmit(transcript);
    }

    function retainTurn(session, reason) {
      if (session.retained || session.resolveSubmit || recording !== session) return;
      session.retained = true;
      setStatus("limit");
      if (onLimit) onLimit(reason);
    }

    function disconnectMic(session) {
      if (session.ended || session.stopping) return;
      session.stopping = true;
      // Keep delivered results even if a recognition provider never sends 'end'.
      session.finalTimer = setTimeout(() => {
        if (recording !== session) return;
        session.recognizer.onend = session.recognizer.onerror = session.recognizer.onresult = null;
        try { session.recognizer.abort(); } catch { /* Already disconnected. */ }
        session.ended = true;
        if (session.resolveSubmit) finishSubmit(session);
      }, FINALIZE_MS);
      try { session.recognizer.stop(); }
      catch { failRecording(session, new Error("麦克风已断开，请重录或输入英文。")); }
    }

    async function start() {
      if (disposed) throw cancelled();
      stop();
      if (window.isSecureContext === false) throw new Error("请通过 HTTPS 或本机地址打开页面后再录音。");
      if (!Recognizer) throw new Error("当前浏览器没有语音识别。请使用支持的浏览器，或输入英文回答。");
      const recognizer = new Recognizer();
      recognizer.lang = "en-US";
      recognizer.interimResults = true;
      recognizer.continuous = true;
      return new Promise((resolve, reject) => {
        const session = {
          recognizer, rejectStart: reject, started: false, ended: false, stopping: false,
          retained: false, text: "", resolveSubmit: null, rejectSubmit: null
        };
        recording = session;
        setStatus("loading");
        recognizer.onstart = () => {
          if (recording !== session) return;
          clearTimeout(session.startTimer);
          session.started = true;
          session.limitTimer = setTimeout(() => {
            if (recording !== session) return;
            disconnectMic(session);
            retainTurn(session, "limit");
          }, MAX_TURN_MS);
          setStatus("recording");
          resolve();
        };
        recognizer.onresult = event => {
          if (recording !== session) return;
          // Result lists include revised interim hypotheses. Rebuild instead of appending duplicates.
          session.text = Array.from(event.results, item => item[0].transcript.trim()).join(" ").trim();
        };
        recognizer.onerror = event => {
          if (recording !== session) return;
          failRecording(session, new Error(recognitionErrors[event.error] || "语音识别中断，请重录或输入英文。"));
        };
        recognizer.onend = () => {
          if (recording !== session) return;
          session.ended = true;
          clearTimeout(session.finalTimer);
          clearTimeout(session.limitTimer);
          if (!session.started) failRecording(session, new Error("录音未启动，请检查麦克风权限。"));
          else if (session.resolveSubmit) finishSubmit(session);
          else if (session.text) retainTurn(session, "ended");
          else if (!session.retained) failRecording(session, new Error(recognitionErrors["no-speech"]));
        };
        session.startTimer = setTimeout(() => failRecording(session,
          new Error("麦克风未启动。请检查浏览器权限，或输入英文回答。")), 25000);
        try { recognizer.start(); }
        catch { failRecording(session, new Error("无法启动麦克风，请检查浏览器权限。")); }
      });
    }

    async function submit() {
      const session = recording;
      if (!session || !session.started) throw new Error("请先录音再提交。");
      if (session.submission) return session.submission;
      session.submission = new Promise((resolve, reject) => {
        session.resolveSubmit = resolve;
        session.rejectSubmit = reject;
      });
      clearTimeout(session.limitTimer);
      setStatus("recognizing");
      if (session.ended) finishSubmit(session);
      else disconnectMic(session);
      return session.submission;
    }

    function interrupted() {
      const wasRecording = Boolean(recording);
      stop();
      if (wasRecording && onInterrupt) onInterrupt("页面已离开，本轮录音已取消。回来后可以重录。");
    }
    function visibilityChanged() {
      if (document.hidden) interrupted();
    }
    window.addEventListener("pagehide", interrupted);
    document.addEventListener("visibilitychange", visibilityChanged);
    // Prime Chrome's asynchronously populated voice inventory.
    if (synthesis) synthesis.getVoices();
    function dispose() {
      disposed = true;
      window.removeEventListener("pagehide", interrupted);
      document.removeEventListener("visibilitychange", visibilityChanged);
      stop();
    }
    return { play, start, submit, stop, dispose };
  };
})();
