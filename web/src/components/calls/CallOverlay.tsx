import { useEffect, useState } from 'react';
import { Avatar } from '../Avatar';
import { Composer } from '../chat/Composer';
import { MessageThread } from '../chat/MessageThread';
import { callKindLabel, formatDuration } from '../../lib/format';
import { useCallStore } from '../../store/call';
import { useAuthStore } from '../../store/auth';
import { useChatStore } from '../../store/chat';
import type { CallQuality } from '../../lib/webrtc';
import { t, useT } from '../../i18n';
import { IconChevronDown, IconChevronUp, IconClose, IconMessage, IconMic, IconMicOff, IconMonitor, IconPhoneOff, IconSettings, IconSwitchCamera, IconVideo, IconVideoOff, IconVolume2, IconVolumeX } from '../Icons';
import { AudioSurface, VideoSurface } from './VideoSurface';
import { VadBadge } from './VadBadge';

function qualityLabel(quality: CallQuality): string {
  switch (quality) {
    case 'good':
      return t('call.qualityGood');
    case 'fair':
      return t('call.qualityFair');
    case 'poor':
      return t('call.qualityPoor');
    default:
      return t('call.qualityUnknown');
  }
}

/** Сколько секунд разговора ждём, прежде чем судить о тишине у собеседника. */
const SILENCE_CHECK_SECONDS = 6;
/** Порог «звук не идёт»: за 6 секунд разговора должно прийти заметно больше. */
const SILENCE_THRESHOLD_BYTES = 1000;

function connectionLabel(state: RTCPeerConnectionState | null, quality: CallQuality): string {
  switch (state) {
    case 'connected':
      return t('call.connConnected', { quality: qualityLabel(quality) });
    case 'connecting':
      return t('call.connConnecting');
    case 'new':
      return t('call.connNew');
    case 'disconnected':
      return t('call.connDisconnected');
    case 'failed':
      return t('call.connFailed');
    case 'closed':
      return t('call.connClosed');
    default:
      return t('call.connDefault');
  }
}

/** Компактный формат объёма трафика для диагностики звука. */
function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return t('call.bytesMb', { value: (bytes / (1024 * 1024)).toFixed(1) });
  if (bytes >= 1024) return t('call.bytesKb', { value: Math.round(bytes / 1024) });
  return t('call.bytesB', { value: bytes });
}

function formatBitrate(bits: number | null): string {
  if (bits === null || !Number.isFinite(bits)) return '—';
  if (bits >= 1_000_000) return `${(bits / 1_000_000).toFixed(1)} Мбит/с`;
  return `${Math.round(bits / 1_000)} кбит/с`;
}

/** Полноэкранный оверлей звонка: видео, таймер, статус, mute/камера/завершить. */
export function CallOverlay() {
  const [chatOpen, setChatOpen] = useState(false);
  const [localVideoHidden, setLocalVideoHidden] = useState(false);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [speakerSinkId, setSpeakerSinkId] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const phase = useCallStore((state) => state.phase);
  const call = useCallStore((state) => state.call);
  const localStream = useCallStore((state) => state.localStream);
  const remoteStream = useCallStore((state) => state.remoteStream);
  const muted = useCallStore((state) => state.muted);
  const cameraEnabled = useCallStore((state) => state.cameraEnabled);
  const screenSharing = useCallStore((state) => state.screenSharing);
  const durationSeconds = useCallStore((state) => state.durationSeconds);
  const connectionState = useCallStore((state) => state.connectionState);
  const quality = useCallStore((state) => state.quality);
  const stats = useCallStore((state) => state.stats);
  const audioBlocked = useCallStore((state) => state.audioBlocked);
  const localAudioLevel = useCallStore((state) => state.localAudioLevel);
  const remoteAudioLevel = useCallStore((state) => state.remoteAudioLevel);
  const localSpeaking = useCallStore((state) => state.localSpeaking);
  const remoteSpeaking = useCallStore((state) => state.remoteSpeaking);
  const micDevices = useCallStore((state) => state.micDevices);
  const micId = useCallStore((state) => state.micId);
  const micBusy = useCallStore((state) => state.micBusy);
  const switchMicrophone = useCallStore((state) => state.switchMicrophone);
  const retryAudioPlayback = useCallStore((state) => state.retryAudioPlayback);
  const setAudioBlocked = useCallStore((state) => state.setAudioBlocked);
  const setAudioRetry = useCallStore((state) => state.setAudioRetry);
  const error = useCallStore((state) => state.error);
  const notice = useCallStore((state) => state.notice);
  const toggleMute = useCallStore((state) => state.toggleMute);
  const toggleCamera = useCallStore((state) => state.toggleCamera);
  const switchCamera = useCallStore((state) => state.switchCamera);
  const switchCameraDevice = useCallStore((state) => state.switchCameraDevice);
  const toggleScreenShare = useCallStore((state) => state.toggleScreenShare);
  const hangup = useCallStore((state) => state.hangup);
  const { t: tr } = useT();
  const myUserId = useAuthStore((state) => state.user?.id ?? null);
  const conversations = useChatStore((state) => state.conversations);
  const loadMessages = useChatStore((state) => state.loadMessages);

  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  useEffect(() => {
    setChatOpen(false);
    setLocalVideoHidden(false);
    setSettingsOpen(false);
    setModeMenuOpen(false);
    setSpeakerOn(false);
    setSpeakerSinkId(null);
  }, [call?.id]);

  useEffect(() => {
    if (!chatOpen || !call?.conversation_id) return;
    void loadMessages(call.conversation_id);
  }, [chatOpen, call?.conversation_id, loadMessages]);

  const toggleSpeaker = async (): Promise<void> => {
    if (speakerOn) {
      setSpeakerOn(false);
      setSpeakerSinkId(null);
      return;
    }
    let sinkId = 'default';
    try {
      const mediaDevices = navigator.mediaDevices as MediaDevices & {
        selectAudioOutput?: () => Promise<MediaDeviceInfo>;
      };
      if (mediaDevices.selectAudioOutput) {
        const output = await mediaDevices.selectAudioOutput();
        sinkId = output.deviceId || 'default';
      } else {
        const outputs = (await mediaDevices.enumerateDevices()).filter((device) => device.kind === 'audiooutput');
        const speaker = outputs.find((device) => /speaker|динамик|громк|hands.?free/i.test(device.label));
        sinkId = speaker?.deviceId || 'default';
      }
    } catch {
      // Если браузер не даёт выбрать выход, оставляем системный default.
    }
    setSpeakerSinkId(sinkId);
    setSpeakerOn(true);
  };

  useEffect(() => {
    const track = localStream?.getVideoTracks()[0];
    if (!cameraEnabled || !track || !navigator.mediaDevices?.enumerateDevices) {
      setCanSwitchCamera(false);
      setCameraDevices([]);
      return;
    }
    let active = true;
    void navigator.mediaDevices.enumerateDevices().then((devices) => {
      const modes = track.getCapabilities?.().facingMode;
      const supportsBothFacingModes = Array.isArray(modes) && modes.includes('user') && modes.includes('environment');
      const videoDeviceIds = new Set(devices.filter((device) => device.kind === 'videoinput').map((device) => device.deviceId).filter(Boolean));
      const cameras = devices.filter((device) => device.kind === 'videoinput');
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      if (active) {
        setCameraDevices(cameras);
        setCanSwitchCamera(supportsBothFacingModes || (isMobile && videoDeviceIds.size > 1));
      }
    }).catch(() => {
      if (active) {
        setCanSwitchCamera(false);
        setCameraDevices([]);
      }
    });
    return () => { active = false; };
  }, [cameraEnabled, localStream]);

  if (phase !== 'outgoing' && phase !== 'active' && phase !== 'ended') return null;
  if (!call) return null;

  const peer = call.peer;
  const peerName = peer?.nickname ?? tr('common.peer');
  const conversation = call.conversation_id
    ? conversations.find((view) => view.conversation.id === call.conversation_id) ?? null
    : null;
  const hasRemoteVideo = Boolean(remoteStream?.getVideoTracks().length);
  const hasLocalVideo = Boolean(localStream?.getVideoTracks().length) && cameraEnabled;
  const currentCameraId = localStream?.getVideoTracks()[0]?.getSettings().deviceId ?? '';
  const hasSettings = micDevices.length > 1 || cameraDevices.length > 1;
  const canShareScreen = typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
  const showVideoLayout = call.kind === 'video' || hasRemoteVideo;
  // Видео собеседника показываем, только если оно реально есть. Во всех
  // остальных случаях звук идёт через отдельный аудиоплеер: без него в
  // аудиозвонке и при выключенной камере собеседника звука не было вообще.
  const showRemoteVideo = showVideoLayout && hasRemoteVideo;

  const audioInBytes = stats?.audioInBytes ?? 0;
  const audioOutBytes = stats?.audioOutBytes ?? 0;
  const audioInLevel = stats?.audioInLevel ?? null;
  const peerSilent =
    phase === 'active' &&
    durationSeconds >= SILENCE_CHECK_SECONDS &&
    audioInBytes < SILENCE_THRESHOLD_BYTES &&
    !audioBlocked;
  // Свой микрофон молчит: уровень нулевой, хотя микрофон не выключен вручную.
  // По опыту это самая частая причина «меня не слышно»: выбрано не то устройство
  // ввода, устройство заглушено в системе или занято другим приложением.
  const canOpenChat = Boolean(call.conversation_id && myUserId && conversation);

  if (phase === 'ended') {
    return (
      <div className="call-overlay">
        <div className="call-overlay__ended">
          <Avatar id={peer?.id ?? call.id} name={peerName} src={peer?.avatar_url} size={92} />
          <h2 className="call-overlay__name">{peerName}</h2>
          <p className="call-overlay__notice">{notice ?? tr('call.ended')}</p>
          {durationSeconds > 0 ? <p className="call-overlay__timer">{tr('call.duration', { time: formatDuration(durationSeconds) })}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="call-overlay">
      <div className="call-overlay__stage">
        {/* Индикаторы активности голоса: видно, говорит собеседник или вы */}
        <span className="call-overlay__vad call-overlay__vad--peer">
          <VadBadge name={peerName} level={remoteAudioLevel} speaking={remoteSpeaking} />
        </span>
        <span className="call-overlay__vad call-overlay__vad--self">
          <VadBadge name={tr('common.you')} level={localAudioLevel} speaking={localSpeaking} muted={muted} />
        </span>
        {hasSettings ? (
          <button
            type="button"
            className={`call-overlay__settings-toggle${settingsOpen ? ' is-active' : ''}`}
            title={tr('call.settings')}
            aria-label={tr('call.settings')}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <IconSettings size={20} />
          </button>
        ) : null}

        {showRemoteVideo ? (
          <VideoSurface
            stream={remoteStream}
            audioSinkId={speakerSinkId}
            className={`call-overlay__remote${remoteSpeaking ? ' is-speaking' : ''}`}
            onPlaybackBlocked={setAudioBlocked}
            onRetryReady={setAudioRetry}
          />
        ) : (
          <>
            <AudioSurface
              stream={remoteStream}
              audioSinkId={speakerSinkId}
              className="call-overlay__remote-audio"
              onPlaybackBlocked={setAudioBlocked}
              onRetryReady={setAudioRetry}
            />
            <div className="call-overlay__audio">
              <div className={`vad-avatar${remoteSpeaking ? ' is-speaking' : ''}`}>
                <Avatar id={peer?.id ?? call.id} name={peerName} src={peer?.avatar_url} size={132} />
              </div>
              <h2 className="call-overlay__name">{peerName}</h2>
              <p className="call-overlay__kind">{callKindLabel(call.kind)}</p>
            </div>
          </>
        )}

        {showVideoLayout && hasLocalVideo && !localVideoHidden ? (
          <div className={`call-overlay__pip${localSpeaking && !muted ? ' is-speaking' : ''}`}>
            <VideoSurface stream={localStream} muted mirror className="call-overlay__local" />
            <button
              type="button"
              className="call-overlay__pip-toggle"
              title={tr('call.hideMyVideo')}
              aria-label={tr('call.hideMyVideo')}
              onClick={() => setLocalVideoHidden(true)}
            >
              <IconVideoOff size={16} />
            </button>
          </div>
        ) : null}

        {showVideoLayout && hasLocalVideo && localVideoHidden ? (
          <button type="button" className="call-overlay__pip-collapsed" title={tr('call.showMyVideo')} aria-label={tr('call.showMyVideo')} onClick={() => setLocalVideoHidden(false)}>
            <IconVideo size={18} />
          </button>
        ) : null}
      </div>

      <div className="call-overlay__info">
        <span className="call-overlay__timer">
          {phase === 'outgoing' ? tr('call.calling') : formatDuration(durationSeconds)}
        </span>
        <span className="call-overlay__state">{connectionLabel(connectionState, quality)}</span>

        {phase === 'active' ? (
          <span className="call-overlay__diag">
            {tr('call.diag', {
              incoming: formatBytes(audioInBytes),
              level: audioInLevel !== null ? tr('call.diagLevel', { level: audioInLevel.toFixed(2) }) : '',
              outgoing: formatBytes(audioOutBytes),
            })}
          </span>
        ) : null}

        {phase === 'active' ? (
          <span className="call-overlay__diag">
            {tr('call.diagVideo', {
              incoming: formatBitrate(stats?.videoBitrateInBps ?? null),
              outgoing: formatBitrate(stats?.videoBitrateOutBps ?? null),
            })}
          </span>
        ) : null}

        {audioBlocked ? (
          <button
            type="button"
            className="call-overlay__unlock"
            onClick={() => retryAudioPlayback?.()}
          >
            {tr('call.unlockAudio')}
          </button>
        ) : null}

        <div className="call-overlay__hint-slots" aria-live="polite">
          <span className="call-overlay__hint-slot">
            <span className={`call-overlay__hint${peerSilent ? '' : ' call-overlay__hint--placeholder'}`}>
              {peerSilent ? tr('call.peerSilent') : '\u00a0'}
            </span>
          </span>
        </div>

        {error ? <span className="call-overlay__error">{error}</span> : null}
      </div>

      {chatOpen && call.conversation_id && myUserId && conversation ? (
        <aside className="call-overlay__chat">
          <div className="call-overlay__chat-head">
            <span>{tr('call.chat')}</span>
            <button type="button" className="call-overlay__chat-close" onClick={() => setChatOpen(false)} aria-label={tr('call.closeChat')}>
              <IconClose size={18} />
            </button>
          </div>
          <MessageThread conversationId={call.conversation_id} members={conversation.members} myUserId={myUserId} />
          <Composer conversationId={call.conversation_id} />
        </aside>
      ) : null}

      <div className="call-overlay__controls">
        {canOpenChat ? (
          <button type="button" className={`call-btn call-btn--round${chatOpen ? ' call-btn--on' : ''}`} title={tr('call.chat')} aria-label={tr('call.chat')} onClick={() => setChatOpen((open) => !open)}>
            <IconMessage size={20} />
          </button>
        ) : null}
        <div className="call-overlay__mode-menu-wrap">
          {modeMenuOpen ? (
            <div className="call-overlay__mode-menu" role="menu" aria-label={tr('call.modes')}>
              {canShareScreen ? (
                <button type="button" className={`call-overlay__mode-icon${screenSharing ? ' is-active' : ''}`} title={screenSharing ? tr('call.stopShare') : tr('call.shareScreen')} aria-label={screenSharing ? tr('call.stopShare') : tr('call.shareScreen')} onClick={() => { toggleScreenShare(); setModeMenuOpen(false); }}>
                  <IconMonitor size={20} />
                </button>
              ) : null}
              {call.kind === 'video' && cameraEnabled && canSwitchCamera && !screenSharing ? (
                <button type="button" className="call-overlay__mode-icon" title={tr('call.switchCamera')} aria-label={tr('call.switchCamera')} onClick={() => { switchCamera(); setModeMenuOpen(false); }}>
                  <IconSwitchCamera size={20} />
                </button>
              ) : null}
              <button type="button" className="call-overlay__mode-icon" title={cameraEnabled ? tr('call.cameraOff') : tr('call.cameraOn')} aria-label={cameraEnabled ? tr('call.cameraOff') : tr('call.cameraOn')} onClick={() => { toggleCamera(); setModeMenuOpen(false); }}>
                {cameraEnabled ? <IconVideo size={20} /> : <IconVideoOff size={20} />}
              </button>
            </div>
          ) : null}
          <button type="button" className={`call-btn call-btn--round call-btn--mode-trigger${cameraEnabled ? ' call-btn--on' : ''}`} title={cameraEnabled ? tr('call.cameraOff') : tr('call.cameraOn')} aria-label={cameraEnabled ? tr('call.cameraOff') : tr('call.cameraOn')} onClick={() => toggleCamera()}>
            {cameraEnabled ? <IconVideo size={20} /> : <IconVideoOff size={20} />}
          </button>
          <button type="button" className={`call-overlay__mode-menu-arrow${modeMenuOpen ? ' is-active' : ''}`} title={tr('call.modes')} aria-label={tr('call.modes')} onClick={() => setModeMenuOpen((open) => !open)}>
            {modeMenuOpen ? <IconChevronDown size={13} className="call-overlay__mode-chevron" /> : <IconChevronUp size={13} className="call-overlay__mode-chevron" />}
          </button>
        </div>
        <button
          type="button"
          className={`call-btn call-btn--round${muted ? ' call-btn--on' : ''}`}
          title={muted ? tr('call.unmute') : tr('call.mute')}
          aria-label={muted ? tr('call.unmute') : tr('call.mute')}
          onClick={toggleMute}
        >
          {muted ? <IconMicOff size={22} /> : <IconMic size={22} />}
        </button>

        {isMobile ? (
          <button type="button" className={`call-btn call-btn--round${speakerOn ? ' call-btn--on' : ''}`} title={speakerOn ? tr('call.earpiece') : tr('call.speaker')} aria-label={speakerOn ? tr('call.earpiece') : tr('call.speaker')} onClick={() => void toggleSpeaker()}>
            {speakerOn ? <IconVolume2 size={22} /> : <IconVolumeX size={22} />}
          </button>
        ) : null}

        <button
          type="button"
          className="call-btn call-btn--round call-btn--hangup"
          title={tr('call.hangup')}
          aria-label={tr('call.hangup')}
          onClick={hangup}
        >
          <IconPhoneOff size={22} />
        </button>
      </div>

      {settingsOpen && hasSettings ? (
        <div className="call-overlay__settings">
          {micDevices.length > 1 ? (
            <label className="call-overlay__mic">
              <span className="call-overlay__mic-label">{tr('call.mic')}</span>
              <select value={micId ?? ''} disabled={micBusy} onChange={(event) => void switchMicrophone(event.target.value)}>
                <option value="">{tr('call.micDefault')}</option>
                {micDevices.map((device) => <option key={device.deviceId} value={device.deviceId}>{device.label}</option>)}
              </select>
            </label>
          ) : null}
          {cameraDevices.length > 1 ? (
            <label className="call-overlay__mic">
              <span className="call-overlay__mic-label">{tr('call.camera')}</span>
              <select value={currentCameraId} onChange={(event) => switchCameraDevice(event.target.value)}>
                {cameraDevices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `${tr('call.camera')} ${index + 1}`}</option>)}
              </select>
            </label>
          ) : null}
        </div>
      ) : null}

      {phase === 'active' && audioInBytes > 0 && !audioBlocked ? (
        <span className="call-overlay__cant-hear">{tr('call.cantHear')}</span>
      ) : null}
    </div>
  );
}
