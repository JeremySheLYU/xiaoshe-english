/* GPT-Live carries audio on WebRTC tracks and JSON control events on oai-events. */
(() => {
  "use strict";

  const CONNECTION_ERROR = "实时语音连接中断了。请检查网络后重新开始。";
  const START_ERROR = "无法建立实时语音连接。请检查网络和服务配置后重试。";

  function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
  }

  function stopTracks(stream) {
    if (stream) for (const track of stream.getTracks()) track.stop();
  }

  function waitForIce(peer, signal) {
    if (peer.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve, reject) => {
      function done() {
        if (!signal.aborted && peer.iceGatheringState !== "complete") return;
        peer.removeEventListener("icegatheringstatechange", done);
        signal.removeEventListener("abort", done);
        if (signal.aborted) reject(new DOMException("已取消连接。", "AbortError"));
        else resolve();
      }
      peer.addEventListener("icegatheringstatechange", done);
      signal.addEventListener("abort", done);
      done();
    });
  }

  const serviceErrors = {
    400: "连接参数未被接受。请检查所选音色与项目配置。",
    401: "项目密钥未通过验证。请重新启动并检查密钥。",
    403: "请确认项目已获 GPT-Live 权限，且所在地区受支持。",
    404: "此项目无法访问 GPT-Live 1.1。",
    429: "语音服务暂时没有可用额度或已达到请求上限，请稍后再试。",
    503: "实时语音服务尚未就绪，请检查本机服务配置。"
  };

  window.createLiveAudio = function createLiveAudio({ onState, onDelta, onError } = {}) {
    let active = null;

    function releaseDevices(s) {
      stopTracks(s.mic);
      s.mic = null;
      if (s.audio) {
        s.audio.pause();
        s.audio.srcObject = null;
        s.audio = null;
      }
    }

    function finish(s, error, confirmed = false) {
      if (active !== s) return;
      active = null; // Events from close(), abort(), and late media permissions now have no effect.
      clearTimeout(s.timer);
      window.removeEventListener("pagehide", close);
      document.removeEventListener("visibilitychange", visibilityChanged);
      s.controller.abort();
      releaseDevices(s);
      if (s.channel) s.channel.close();
      if (s.peer) s.peer.close();
      if (!s.started) s.ready.reject(error || new DOMException("已取消连接。", "AbortError"));
      if (s.closed) s.closed.resolve(confirmed);
      onState?.("closed");
      if (error && s.started && !s.closing) onError?.(error.message);
    }

    function onMessage(s, data) {
      if (active !== s) return;
      let event;
      try { event = JSON.parse(data); } catch { return; }
      if (!event || typeof event !== "object") return;
      if (event.type === "session.closed") {
        const failed = !s.started || ["connection_lost", "content"].includes(event.reason);
        finish(s, failed ? new Error("实时语音服务已结束本次通话。") : null, true);
        return;
      }
      if (s.closing) return;
      if (event.type === "error") {
        finish(s, new Error("实时语音服务未能处理这次请求，请重新连接。"));
        return;
      }
      if (event.type === "session.started" && !s.started) {
        clearTimeout(s.timer);
        s.started = true;
        s.ready.resolve();
        onState?.("connected");
        return;
      }
      if (!s.started || typeof event.delta !== "string") return;
      const role = event.type === "session.input_transcript.delta" ? "user"
        : event.type === "session.output_transcript.delta" ? "assistant" : null;
      if (role) onDelta?.(role, event.delta, event.start_ms, event.end_ms);
    }

    async function negotiate(s, { scene, day, attempt, guided, voice }) {
      if (active !== s) return;
      if (window.isSecureContext === false || !window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) {
        finish(s, new Error("请在支持麦克风的浏览器中，通过本机地址或 HTTPS 打开。"));
        return;
      }
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (error) {
        const message = error?.name === "NotAllowedError" ? "麦克风权限未开启，请允许录音后再试。"
          : "无法使用麦克风，请检查设备后再试。";
        finish(s, new Error(message));
        return;
      }
      if (active !== s) { stopTracks(stream); return; }
      s.mic = stream;
      const tracks = stream.getAudioTracks();
      if (!tracks.length) { finish(s, new Error("没有可用的麦克风。")); return; }
      const peer = s.peer = new window.RTCPeerConnection();
      s.audio = document.createElement("audio");
      s.audio.autoplay = true;
      s.audio.playsInline = true;
      peer.ontrack = ({ track, streams }) => {
        if (active !== s || s.closing || track.kind !== "audio") return;
        s.audio.srcObject = streams?.[0] || new MediaStream([track]);
        s.audio.play().catch(() => {
          if (active === s && !s.closing) finish(s, new Error("浏览器未能播放声音，请允许本站播放后重新连接。"));
        });
      };
      const lost = () => finish(s, new Error(CONNECTION_ERROR));
      peer.onconnectionstatechange = () => {
        if (["failed", "disconnected", "closed"].includes(peer.connectionState)) lost();
      };
      for (const track of tracks) {
        track.enabled = !s.muted;
        track.addEventListener("ended", () => { if (!s.closing) lost(); }, { once: true });
        peer.addTrack(track, stream);
      }
      const channel = s.channel = peer.createDataChannel("oai-events");
      channel.onmessage = ({ data }) => onMessage(s, data);
      channel.onerror = channel.onclose = lost;
      const offer = await peer.createOffer();
      if (active !== s) return;
      await peer.setLocalDescription(offer);
      if (active !== s) return;
      await waitForIce(peer, s.controller.signal);
      if (active !== s) return;
      const sdp = peer.localDescription?.sdp;
      if (!sdp) { finish(s, new Error(START_ERROR)); return; }
      const response = await fetch("/api/live/session", {
        method: "POST", mode: "same-origin", redirect: "error", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp, scene, day, attempt, guided, voice }), signal: s.controller.signal
      });
      if (active !== s) return;
      if (!response.ok) { finish(s, new Error(serviceErrors[response.status] || START_ERROR)); return; }
      const { transport } = await response.json();
      if (active !== s) return;
      if (transport?.type !== "webrtc" || typeof transport.sdp !== "string" || !transport.sdp.trim()) {
        finish(s, new Error(START_ERROR));
        return;
      }
      await peer.setRemoteDescription({ type: "answer", sdp: transport.sdp });
      // The POST starts Live. Application commands must wait for session.started.
    }

    function connect(options = {}) {
      if (active) return Promise.reject(new Error("请先结束当前通话。"));
      const s = { ready: deferred(), controller: new AbortController(), muted: false, started: false, closing: false };
      active = s;
      s.timer = setTimeout(() => finish(s, new Error("连接超时，请检查麦克风权限及网络后重试。")), 45000);
      window.addEventListener("pagehide", close);
      document.addEventListener("visibilitychange", visibilityChanged);
      onState?.("connecting");
      negotiate(s, options).catch(() => finish(s, new Error(START_ERROR)));
      return s.ready.promise;
    }

    function append(type, content) {
      const s = active;
      if (!s?.started || s.closing || s.channel?.readyState !== "open") throw new Error("请先接通实时语音。");
      if (typeof content !== "string" || !content.trim()) throw new Error("缺少要发送的文字。");
      try {
        s.channel.send(JSON.stringify({ type, delegation_id: null, content }));
      } catch {
        finish(s, new Error(CONNECTION_ERROR));
        throw new Error(CONNECTION_ERROR);
      }
    }

    function mute(value) {
      if (!active || active.closing) return;
      active.muted = Boolean(value);
      for (const track of active.mic?.getAudioTracks() || []) track.enabled = !active.muted;
    }

    function close() {
      const s = active;
      if (!s) return Promise.resolve(false);
      if (s.closed) return s.closed.promise;
      s.closed = deferred();
      s.closing = true;
      releaseDevices(s);
      if (s.started && s.channel?.readyState === "open") {
        // The microphone stops now; keep data and the peer alive for the final acknowledgment.
        s.timer = setTimeout(() => finish(s), 5000);
        try { s.channel.send(JSON.stringify({ type: "session.close" })); }
        catch { finish(s); }
      } else finish(s);
      return s.closed.promise;
    }
    function visibilityChanged() { if (document.hidden) close(); }

    return {
      connect, say: text => append("session.commentary.append", text),
      instruct: text => append("session.instructions.append", text), mute, close
    };
  };
})();
