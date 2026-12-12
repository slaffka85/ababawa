/**
 * WebRTC 1:1 с perfect negotiation (docs/WS-PROTOCOL.md, раздел «WebRTC-сигналинг»).
 *
 * Роли: `polite = (myUserId > peerUserId)` — формула симметрична, поэтому обе
 * стороны вычисляют её независимо и получают ровно одного polite и одного impolite.
 * Инициатор звонка обычно impolite, но при коллизии offer'ов решает именно формула.
 *
 * Схема установления соединения (детерминированная, без лишней glare):
 *  - звонящий: getUserMedia → addTrack → negotiationneeded → offer;
 *  - вызываемый: getUserMedia → ждёт offer → setRemoteDescription(offer) →
 *    addTrack (переиспользует transceiver'ы из offer'а) → answer.
 *    Треки добавляются строго после setRemoteDescription, иначе addTrack породил бы
 *    собственный offer и встречный offer-коллизию на ровном месте.
 *
 * Восстановление ICE, статистика и телеметрия вынесены в отдельные модули
 * (ice-recovery.ts, call-stats.ts, telemetry.ts): CallSession остаётся
 * единственной точкой жизненного цикла RTCPeerConnection.
 */
import { configApi } from './api';
import { t } from '../i18n';
import { pluralize } from './format';
import { audioTrackConstraints, rememberedMicId, rememberMicId, shouldFallbackToDefaultMic } from './media-devices';
import { loadCallConfig, normalizeCallConfig } from './call-config';
import type { CallRuntimeConfig } from './call-config';
import { StatsAggregator, emptyStatsSummary, isDegraded } from './call-stats';
import type { CallStatsSummary } from './call-stats';
import { IceRecoveryController } from './ice-recovery';
import type {
  IceAttemptFailedInfo,
  IceAttemptInfo,
  IceExhaustedInfo,
  IceRecoveredInfo,
  IceRecoveryTimers,
} from './ice-recovery';
import { SessionNegotiator } from './negotiation';
import type { NegotiationSignal } from './negotiation';
import type { CallTelemetry, PeerRole } from './telemetry';
import type { CallKind, IceServer, SignalPayload } from './types';

export type { CallQuality, CallStatsSummary } from './call-stats';
export type CameraFacingMode = 'user' | 'environment';

export const DEFAULT_ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

function toRtcIceServer(server: IceServer): RTCIceServer | null {
  const urls = Array.isArray(server.urls) ? server.urls.filter(Boolean) : server.urls;
  if (!urls || (Array.isArray(urls) && urls.length === 0)) return null;
  const result: RTCIceServer = { urls };
  if (server.username) result.username = server.username;
  if (server.credential) result.credential = server.credential;
  return result;
}

let cachedIceServers: RTCIceServer[] | null = null;

/** ICE-серверы из GET /config/ice; при любой ошибке — встроенный STUN-дефолт. */
export async function loadIceServers(): Promise<RTCIceServer[]> {
  if (cachedIceServers) return cachedIceServers;
  try {
    const config = await configApi.ice();
    const servers = (config.ice_servers ?? [])
      .map(toRtcIceServer)
      .filter((item): item is RTCIceServer => item !== null);
    cachedIceServers = servers.length > 0 ? servers : DEFAULT_ICE_SERVERS;
  } catch {
    cachedIceServers = DEFAULT_ICE_SERVERS;
  }
  return cachedIceServers;
}

export interface CallSessionOptions {
  callId: string;
  kind: CallKind;
  myUserId: string;
  peerUserId: string;
  /** Идентификатор WebRTC-сессии; новый RTCPeerConnection — новый sessionId. */
  sessionId?: string;
  /** Роль в звонке для телеметрии: caller/callee. */
  peerRole?: PeerRole;
  /** Переопределения таймаутов/частот (в тестах и для нестандартных сетей). */
  config?: Partial<CallRuntimeConfig>;
  /** Клиентская телеметрия; null — не отправлять. */
  telemetry?: CallTelemetry | null;
  /** Отправка call.signal с payload. */
  sendSignal: (payload: SignalPayload) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onLocalStream: (stream: MediaStream) => void;
  onConnectionState: (state: RTCPeerConnectionState) => void;
  onError: (message: string) => void;
  /** Восстановление ICE исчерпало попытки: понятная причина для UI. */
  onConnectionRecoveryFailed?: (reason: string) => void;
  /** Камера физически включена/выключена (для индикатора и кнопки). */
  onCameraEnabledChange?: (enabled: boolean) => void;
  onCameraFacingChange?: (mode: CameraFacingMode) => void;
  onScreenSharingChange?: (sharing: boolean) => void;
  /** Диагностический callback: новая сводка статистики. */
  onStats?: (stats: CallStatsSummary) => void;
}

const STATS_MAX_BACKOFF_MS = 30_000;

/** Новый идентификатор WebRTC-сессии: каждый RTCPeerConnection получает свой. */
export function createSessionId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID();
  return `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function describeMediaError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return t('media.denied');
    case 'NotFoundError':
    case 'OverconstrainedError':
      return t('media.missing');
    case 'NotReadableError':
      return t('media.busy');
    default:
      return error instanceof Error ? error.message : t('media.failed');
  }
}

export class CallSession {
  readonly callId: string;
  readonly sessionId: string;
  readonly kind: CallKind;
  readonly polite: boolean;
  readonly peerRole: PeerRole;
  readonly remoteStream = new MediaStream();

  private readonly pc: RTCPeerConnection;
  private readonly options: CallSessionOptions;
  private readonly config: CallRuntimeConfig;
  private readonly telemetry: CallTelemetry | null;
  private readonly negotiator: SessionNegotiator;
  private readonly recovery: IceRecoveryController;
  private readonly statsAggregator = new StatsAggregator();

  private localStream: MediaStream | null = null;

  private closed = false;
  private statsTimer: number | null = null;
  private statsStarted = false;
  private statsInFlight = false;
  private latestStats: CallStatsSummary;
  private previousDegraded = false;
  private lastStatsTelemetryAt = 0;

  private cameraEnabled = false;
  private cameraFacingMode: CameraFacingMode = 'user';
  private screenTrack: MediaStreamTrack | null = null;
  private screenSharing = false;
  private placeholderVideoTrack: MediaStreamTrack | null = null;
  private currentConnectionState: RTCPeerConnectionState;
  private restartAttempt = 0;
  private restartAttemptId: string | null = null;
  private readonly sessionStartedAt = Date.now();

  constructor(options: CallSessionOptions, iceServers: RTCIceServer[]) {
    this.callId = options.callId;
    this.sessionId = options.sessionId ?? createSessionId();
    this.kind = options.kind;
    this.options = options;
    this.peerRole = options.peerRole ?? (options.myUserId > options.peerUserId ? 'callee' : 'caller');
    this.config = normalizeCallConfig(loadCallConfig(options.config));
    this.telemetry = options.telemetry ?? null;
    this.telemetry?.beginSession(this.sessionId);
    this.latestStats = emptyStatsSummary(this.config.statsIntervalMs);

    // Строковое сравнение UUID: одинаковый результат на обеих сторонах.
    this.polite = options.myUserId > options.peerUserId;

    this.pc = new RTCPeerConnection({
      iceServers,
      bundlePolicy: 'max-bundle',
      iceCandidatePoolSize: 2,
    });
    this.currentConnectionState = this.pc.connectionState;
    this.telemetry?.event('session_started', {
      details: {
        kind: this.kind,
        polite: this.polite,
        ice_server_count: iceServers.length,
        bundle_policy: 'max-bundle',
      },
      statsIntervalMs: this.config.statsIntervalMs,
    });

    this.negotiator = new SessionNegotiator(
      this.pc,
      { polite: this.polite },
      {
        sendSignal: (payload: NegotiationSignal) => this.sendSignal(payload),
        onError: (message) => this.options.onError(message),
        onRemoteOffer: () => this.attachPreparedTracks(),
        onAnswerApplied: () => {
          // Ответ применён: restart больше не «в полёте», но фактическое
          // восстановление подтверждает connected/attempt timeout.
        },
        onOfferCollision: ({ polite, action, remoteUfrag }) => {
          this.telemetry?.event('offer_collision', {
            details: { polite, action, remote_ufrag_present: remoteUfrag !== null },
            restartAttempt: this.restartAttempt,
            restartAttemptId: this.restartAttemptId,
          });
        },
        onIceRestartFailed: (error) => {
          this.recovery.attemptFailed(error);
        },
        onIgnoredCandidate: (reason) => {
          this.telemetry?.event('candidate_ignored', {
            details: { reason },
            priority: 'low',
            restartAttempt: this.restartAttempt,
            restartAttemptId: this.restartAttemptId,
          });
        },
      },
    );

    this.recovery = new IceRecoveryController(
      {
        disconnectedGraceMs: this.config.disconnectedGraceMs,
        attemptTimeoutMs: this.config.iceRestartAttemptTimeoutMs,
        maxAttempts: this.config.iceRestartMaxAttempts,
        backoffBaseMs: this.config.iceRestartBackoffBaseMs,
        backoffMaxMs: this.config.iceRestartBackoffMaxMs,
      },
      {
        onAttempt: (info) => this.onIceRestartAttempt(info),
        onAttemptFailed: (info) => this.onIceAttemptFailed(info),
        onRecovered: (info) => this.onIceRecoverySucceeded(info),
        onExhausted: (info) => this.onIceRecoveryExhausted(info),
        onPhaseChange: (phase, detail) => {
          if (phase === 'backoff' || phase === 'waiting') {
            this.telemetry?.event('ice_state_changed', {
              details: { phase, reason: detail.reason, attempt: detail.attempt },
              priority: 'low',
              restartAttempt: detail.attempt,
              restartAttemptId: this.restartAttemptId,
            });
          }
        },
      },
      {
        createId: createSessionId,
        isConnected: () => this.pc.connectionState === 'connected',
      } satisfies { createId: () => string; isConnected: () => boolean; timers?: IceRecoveryTimers },
    );

    this.pc.onicecandidate = (event) => {
      // Пустой candidate (end-of-candidates) не пересылаем — так требует контракт.
      if (!event.candidate || !event.candidate.candidate) return;
      this.sendSignal({
        type: 'candidate',
        candidate: event.candidate.candidate,
        sdp_mid: event.candidate.sdpMid ?? null,
        sdp_mline_index: event.candidate.sdpMLineIndex ?? null,
        username_fragment: event.candidate.usernameFragment ?? null,
      });
    };

    this.pc.ontrack = (event) => {
      const isNewTrack = !this.remoteStream.getTracks().some((track) => track.id === event.track.id);
      if (isNewTrack) {
        this.remoteStream.addTrack(event.track);
        // MediaStream остаётся тем же объектом, когда браузер добавляет в него
        // вторую дорожку (часто видео после аудио). Публикуем новый wrapper,
        // иначе React/Zustand могут не перерисовать VideoSurface из-за той же
        // ссылки, и видео проявится только после следующего нажатия в UI.
        this.options.onRemoteStream(new MediaStream(this.remoteStream.getTracks()));
      }
    };

    this.pc.onnegotiationneeded = () => {
      void this.negotiator.negotiationNeeded();
    };

    this.pc.onconnectionstatechange = () => {
      this.handleConnectionState(this.pc.connectionState);
    };

    this.pc.oniceconnectionstatechange = () => {
      this.telemetry?.event('ice_state_changed', {
        details: {
          ice_connection_state: this.pc.iceConnectionState,
          connection_state: this.pc.connectionState,
        },
        priority: 'low',
        restartAttempt: this.restartAttempt,
        restartAttemptId: this.restartAttemptId,
      });
    };
  }

  static async create(options: CallSessionOptions): Promise<CallSession> {
    const iceServers = await loadIceServers();
    return new CallSession(options, iceServers);
  }

  get isClosed(): boolean {
    return this.closed;
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getPeerRole(): PeerRole {
    return this.peerRole;
  }

  getRestartAttempt(): number {
    return this.restartAttempt;
  }

  getRestartAttemptId(): string | null {
    return this.restartAttemptId;
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  getConnectionState(): RTCPeerConnectionState {
    return this.pc.connectionState;
  }

  isCameraEnabled(): boolean {
    return this.cameraEnabled;
  }

  isScreenSharing(): boolean {
    return this.screenSharing;
  }

  isMuted(): boolean {
    return (this.localStream?.getAudioTracks() ?? []).every((track) => !track.enabled);
  }

  /** Роль звонящего: получаем медиа, добавляем треки — offer уйдёт сам по negotiationneeded. */
  async startAsCaller(): Promise<void> {
    this.localStream = await this.acquireMedia(this.kind === 'video');
    this.cameraEnabled = this.localStream.getVideoTracks().length > 0;
    this.options.onLocalStream(this.localStream);
    this.options.onCameraEnabledChange?.(this.cameraEnabled);
    for (const track of this.localStream.getTracks()) this.pc.addTrack(track, this.localStream);
  }

  /**
   * Роль вызываемого: получаем медиа, но треки добавляем позже — внутри обработки
   * входящего offer'а (см. applyOffer), чтобы переиспользовать его transceiver'ы.
   */
  async prepareAsAnswerer(): Promise<void> {
    this.localStream = await this.acquireMedia(this.kind === 'video');
    this.cameraEnabled = this.localStream.getVideoTracks().length > 0;
    this.options.onLocalStream(this.localStream);
    this.options.onCameraEnabledChange?.(this.cameraEnabled);
  }

  /** Обработка call.signal: offer/answer/candidate по правилам perfect negotiation. */
  async handleSignal(payload: SignalPayload): Promise<void> {
    if (this.closed) return;
    await this.negotiator.handleSignal(payload);
  }

  /** Включить камеру: новый трек → renegotiation (offer/answer), соединение не пересобираем. */
  async enableCamera(): Promise<void> {
    if (this.closed) return;
    if (this.localStream?.getVideoTracks().length) {
      for (const track of this.localStream.getVideoTracks()) track.enabled = true;
      this.cameraEnabled = true;
      this.options.onCameraEnabledChange?.(true);
      return;
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.cameraFacingMode } });
      const [videoTrack] = media.getVideoTracks();
      if (!videoTrack) return;
      await this.replaceVideoTrack(videoTrack);
      this.cameraEnabled = true;
      this.options.onCameraEnabledChange?.(true);
      // Дальше negotiationneeded сам отправит новый offer — соединение не пересобирается.
    } catch (error) {
      this.options.onError(describeMediaError(error));
    }
  }

  /**
   * Выключить камеру. Трек именно останавливаем (а не просто enabled=false),
   * чтобы погас аппаратный индикатор камеры.
   */
  async disableCamera(): Promise<void> {
    if (this.screenSharing) {
      await this.stopScreenShare();
      return;
    }
    const stream = this.localStream;
    if (stream) {
      for (const track of stream.getVideoTracks()) {
        const sender = this.pc.getSenders().find((item) => item.track === track);
        if (sender) {
          // Не оставляем удалённому video-element последний кадр камеры:
          // вместо null отправляем живой чёрный поток, который явно показывает
          // состояние «камера выключена».
          const placeholder = this.createPlaceholderVideoTrack(track);
          this.placeholderVideoTrack = placeholder;
          await sender.replaceTrack(placeholder);
        }
        if (this.placeholderVideoTrack !== track) track.stop();
        stream.removeTrack(track);
      }
    }
    this.cameraEnabled = false;
    this.options.onCameraEnabledChange?.(false);
    if (stream) this.options.onLocalStream(stream);
  }

  toggleCamera(): Promise<void> {
    if (this.cameraEnabled) {
      return this.disableCamera();
    }
    return this.enableCamera();
  }

  async switchCamera(): Promise<void> {
    if (this.closed || !this.cameraEnabled || this.screenSharing) return;
    const next: CameraFacingMode = this.cameraFacingMode === 'user' ? 'environment' : 'user';
    try {
      const currentTrack = this.localStream?.getVideoTracks()[0];
      if (currentTrack) {
        // На телефонах getUserMedia эксклюзивно удерживает камеру. Сначала
        // просим уже открытую дорожку сменить facingMode — это не создаёт
        // второе устройство и не вызывает "device is in use".
        try {
          await currentTrack.applyConstraints({ facingMode: { exact: next } });
          this.cameraFacingMode = next;
          this.options.onCameraFacingChange?.(next);
          this.options.onLocalStream(this.ensureLocalStream());
          return;
        } catch {
          // Если браузер не умеет менять facingMode у текущей дорожки,
          // используем запасной путь ниже.
          currentTrack.stop();
          this.localStream?.removeTrack(currentTrack);
        }
      }
      let media: MediaStream;
      try {
        media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: next } } });
      } catch {
        media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } });
      }
      const [videoTrack] = media.getVideoTracks();
      if (!videoTrack) throw new Error(t('media.missing'));
      await this.replaceVideoTrack(videoTrack);
      this.cameraFacingMode = next;
      this.options.onCameraFacingChange?.(next);
    } catch (error) {
      this.options.onError(describeMediaError(error));
    }
  }

  async switchCameraDevice(deviceId: string): Promise<void> {
    if (this.closed || !deviceId || !this.cameraEnabled || this.screenSharing) return;
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: deviceId } } });
      const [videoTrack] = media.getVideoTracks();
      if (!videoTrack) throw new Error(t('media.missing'));
      await this.replaceVideoTrack(videoTrack);
      this.options.onCameraFacingChange?.(videoTrack.getSettings().facingMode === 'environment' ? 'environment' : 'user');
    } catch (error) {
      this.options.onError(describeMediaError(error));
    }
  }

  async toggleScreenShare(): Promise<void> {
    if (this.screenSharing) {
      await this.stopScreenShare();
      return;
    }
    if (this.closed || !navigator.mediaDevices.getDisplayMedia) {
      this.options.onError(t('media.screenShareUnsupported'));
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const [track] = display.getVideoTracks();
      if (!track) return;
      this.screenTrack = track;
      this.screenSharing = true;
      track.onended = () => { void this.stopScreenShare(); };
      await this.replaceVideoTrack(track);
      this.cameraEnabled = true;
      this.options.onCameraEnabledChange?.(true);
      this.options.onScreenSharingChange?.(true);
    } catch (error) {
      this.options.onError(describeMediaError(error));
    }
  }

  private async stopScreenShare(): Promise<void> {
    if (!this.screenSharing) return;
    const screenTrack = this.screenTrack;
    this.screenTrack = null;
    this.screenSharing = false;
    if (screenTrack) {
      screenTrack.onended = null;
      screenTrack.stop();
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.cameraFacingMode } });
      const [cameraTrack] = media.getVideoTracks();
      if (cameraTrack) {
        await this.replaceVideoTrack(cameraTrack);
        this.cameraEnabled = true;
      }
    } catch (error) {
      this.disableCamera();
      this.options.onError(describeMediaError(error));
    }
    this.options.onScreenSharingChange?.(false);
    this.options.onCameraEnabledChange?.(this.cameraEnabled);
  }

  private async replaceVideoTrack(newTrack: MediaStreamTrack, stopOld = true): Promise<void> {
    const stream = this.ensureLocalStream();
    const sender = this.pc.getSenders().find((item) => item.track?.kind === 'video')
      ?? this.pc.getTransceivers().find((item) => item.receiver.track.kind === 'video')?.sender;
    if (sender) await sender.replaceTrack(newTrack);
    else this.pc.addTrack(newTrack, stream);
    if (this.placeholderVideoTrack && this.placeholderVideoTrack !== newTrack) {
      this.placeholderVideoTrack.stop();
      this.placeholderVideoTrack = null;
    }
    for (const oldTrack of stream.getVideoTracks()) {
      if (oldTrack === newTrack) continue;
      stream.removeTrack(oldTrack);
      if (stopOld) oldTrack.stop();
    }
    stream.addTrack(newTrack);
    this.options.onLocalStream(stream);
  }

  private createPlaceholderVideoTrack(fallback: MediaStreamTrack): MediaStreamTrack {
    if (this.placeholderVideoTrack && this.placeholderVideoTrack.readyState === 'live') {
      return this.placeholderVideoTrack;
    }
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 2;
      canvas.height = 2;
      const context = canvas.getContext('2d');
      context?.fillRect(0, 0, canvas.width, canvas.height);
      const stream = canvas.captureStream(5);
      const [track] = stream.getVideoTracks();
      if (track) return track;
    } catch {
      // Старые мобильные браузеры могут не поддерживать canvas.captureStream.
    }
    fallback.enabled = false;
    return fallback;
  }

  mute(): void {
    for (const track of this.localStream?.getAudioTracks() ?? []) track.enabled = false;
  }

  unmute(): void {
    for (const track of this.localStream?.getAudioTracks() ?? []) track.enabled = true;
  }

  /**
   * Полное завершение: останавливаем статистику, отменяем таймеры ICE restart,
   * прекращаем приём телеметрии, закрываем RTCPeerConnection и очищаем контекст.
   */
  hangup(reason = 'hangup'): void {
    if (this.closed) return;
    this.closed = true;

    this.recovery.cancel(reason);
    this.negotiator.close();
    this.stopStatsPolling();
    this.statsAggregator.reset();

    const telemetry = this.telemetry;
    telemetry?.event('session_ended', {
      sessionId: this.sessionId,
      restartAttempt: this.restartAttempt,
      restartAttemptId: this.restartAttemptId,
      selectedCandidatePairId: this.latestStats.candidatePairId,
      statsIntervalMs: this.latestStats.statsIntervalMs,
      details: {
        reason,
        duration_ms: Math.max(0, Date.now() - this.sessionStartedAt),
        connection_state: this.pc.connectionState,
        ice_connection_state: this.pc.iceConnectionState,
        restart_attempts: this.restartAttempt,
        candidate_pair_id: this.latestStats.candidatePairId,
        local_candidate_type: this.latestStats.localCandidateType,
        remote_candidate_type: this.latestStats.remoteCandidateType,
      },
    });

    for (const track of this.localStream?.getTracks() ?? []) {
      try {
        track.stop();
      } catch {
        // трек мог быть уже остановлен
      }
    }
    this.placeholderVideoTrack?.stop();
    this.placeholderVideoTrack = null;
    this.localStream = null;
    this.cameraEnabled = false;
    this.options.onCameraEnabledChange?.(false);

    for (const track of this.remoteStream.getTracks()) {
      try {
        track.stop();
      } catch {
        // игнорируем
      }
    }

    try {
      this.pc.close();
    } catch {
      // peer connection мог быть уже закрыт
    }

    this.latestStats = emptyStatsSummary(this.config.statsIntervalMs);
    this.restartAttempt = 0;
    this.restartAttemptId = null;
  }

  /**
   * Принудительная renegotiation с ICE restart. Используется после реконнекта WS:
   * сигналинг мог потерять кандидатов, и соединение нужно пересобрать.
   */
  renegotiate(reason = 'ws_resync'): void {
    if (this.closed) return;
    this.telemetry?.event('ice_restart_requested', {
      details: {
        reason,
        connection_state: this.pc.connectionState,
        ice_connection_state: this.pc.iceConnectionState,
      },
      restartAttempt: this.restartAttempt,
      restartAttemptId: this.restartAttemptId,
    });
    this.recovery.requestRestart(reason);
  }

  /**
   * Восстановить первый offer вызывающего, если он был отправлен, пока второй
   * участник был офлайн (например, приложение запустили по FCM уведомлению).
   * Без rollback RTCPeerConnection остаётся в have-local-offer и не создаёт
   * новый negotiationneeded после того, как адресат подключился.
   */
  async recoverUnansweredOffer(): Promise<void> {
    if (this.closed || this.pc.remoteDescription) return;
    try {
      await this.negotiator.recoverUnansweredOffer();
    } catch (error) {
      this.options.onError(describeMediaError(error));
    }
  }

  stopStatsPolling(): void {
    this.statsStarted = false;
    if (this.statsTimer !== null) {
      window.clearTimeout(this.statsTimer);
      this.statsTimer = null;
    }
  }

  /* ---------------- статистика ---------------- */

  /** Последняя собранная сводка (не запускает новый getStats). */
  async stats(): Promise<CallStatsSummary> {
    if (this.closed) return emptyStatsSummary(this.config.statsIntervalMs);
    return this.latestStats;
  }

  /** Периодический опрос getStats для индикатора качества и телеметрии. */
  startStatsPolling(onStats: (stats: CallStatsSummary) => void): void {
    this.stopStatsPolling();
    this.statsStarted = true;
    this.options.onStats = onStats;
    this.scheduleStatsPolling(0);
  }

  private currentStatsInterval(): number {
    if (this.recovery.isRestarting()) return this.config.statsRestartIntervalMs;
    if (this.previousDegraded) return this.config.statsDegradedIntervalMs;
    return this.config.statsIntervalMs;
  }

  private scheduleStatsPolling(delayMs?: number): void {
    if (!this.statsStarted || this.closed || this.statsTimer !== null) return;
    const delay = delayMs ?? this.currentStatsInterval();
    this.statsTimer = window.setTimeout(() => {
      this.statsTimer = null;
      void this.collectStats();
    }, Math.max(0, delay));
  }

  private async collectStats(): Promise<void> {
    if (!this.statsStarted || this.closed || this.statsInFlight) return;
    this.statsInFlight = true;
    const intervalMs = this.currentStatsInterval();
    try {
      const report = await this.pc.getStats();
      if (this.closed) return;
      const summary = this.statsAggregator.sample(report, intervalMs, Date.now());
      this.applyStats(summary);
    } catch {
      // Браузер может бросить InvalidStateError сразу после close — просто
      // планируем следующий опрос, не ломая звонок.
    } finally {
      this.statsInFlight = false;
      if (this.statsStarted && !this.closed) {
        const next = this.currentStatsInterval();
        // При повторных ошибках не крутимся вхолостую.
        this.scheduleStatsPolling(this.latestStats.sampledAt === 0 ? STATS_MAX_BACKOFF_MS : next);
      }
    }
  }

  private applyStats(summary: CallStatsSummary): void {
    const previous = this.latestStats;
    this.latestStats = summary;
    this.options.onStats?.(summary);
    this.telemetry?.updateStatsInterval(summary.statsIntervalMs);
    this.telemetry?.updateSelectedCandidatePair(summary.candidatePairId);

    if (
      previous.candidatePairId &&
      summary.candidatePairId &&
      previous.candidatePairId !== summary.candidatePairId
    ) {
      this.telemetry?.event('candidate_pair_changed', {
        details: {
          previous_candidate_pair_id: previous.candidatePairId,
          next_candidate_pair_id: summary.candidatePairId,
          local_candidate_type: summary.localCandidateType,
          remote_candidate_type: summary.remoteCandidateType,
        },
        selectedCandidatePairId: summary.candidatePairId,
        statsIntervalMs: summary.statsIntervalMs,
        restartAttempt: this.restartAttempt,
        restartAttemptId: this.restartAttemptId,
      });
    }

    const degraded = isDegraded(summary);
    if (degraded && !this.previousDegraded) {
      this.telemetry?.event('stats_degraded', {
        details: {
          quality: summary.quality,
          rtt_ms: summary.rttMs,
          interval_loss_percent: summary.intervalLossPercent,
          bitrate_in_bps: summary.bitrateInBps,
          bitrate_out_bps: summary.bitrateOutBps,
          candidate_pair_id: summary.candidatePairId,
        },
        selectedCandidatePairId: summary.candidatePairId,
        statsIntervalMs: summary.statsIntervalMs,
        restartAttempt: this.restartAttempt,
        restartAttemptId: this.restartAttemptId,
      });
    } else if (!degraded && this.previousDegraded) {
      this.telemetry?.event('stats_recovered', {
        details: {
          quality: summary.quality,
          rtt_ms: summary.rttMs,
          interval_loss_percent: summary.intervalLossPercent,
          bitrate_in_bps: summary.bitrateInBps,
          bitrate_out_bps: summary.bitrateOutBps,
        },
        selectedCandidatePairId: summary.candidatePairId,
        statsIntervalMs: summary.statsIntervalMs,
        restartAttempt: this.restartAttempt,
        restartAttemptId: this.restartAttemptId,
      });
    }
    this.previousDegraded = degraded;

    const now = Date.now();
    if (now - this.lastStatsTelemetryAt >= this.config.statsTelemetryIntervalMs) {
      this.lastStatsTelemetryAt = now;
      this.telemetry?.event('stats_sample', {
        details: {
          rtt_ms: summary.rttMs,
          jitter_ms: summary.jitterMs,
          packets_lost: summary.packetsLost,
          packets_received: summary.packetsReceived,
          packets_lost_delta: summary.packetsLostDelta,
          packets_received_delta: summary.packetsReceivedDelta,
          loss_percent: summary.lossPercent,
          interval_loss_percent: summary.intervalLossPercent,
          bitrate_in_bps: summary.bitrateInBps,
          bitrate_out_bps: summary.bitrateOutBps,
          available_outgoing_bitrate_bps: summary.availableOutgoingBitrateBps,
          local_candidate_type: summary.localCandidateType,
          remote_candidate_type: summary.remoteCandidateType,
          inbound_ssrc: summary.inboundSsrc,
          outbound_ssrc: summary.outboundSsrc,
          delta_reset: summary.deltaReset,
          video_in_bytes: summary.videoInBytes,
          video_out_bytes: summary.videoOutBytes,
          video_bitrate_in_bps: summary.videoBitrateInBps,
          video_bitrate_out_bps: summary.videoBitrateOutBps,
          video_frames_received: summary.videoFramesReceived,
          video_frames_decoded: summary.videoFramesDecoded,
          video_frames_dropped: summary.videoFramesDropped,
          video_frames_encoded: summary.videoFramesEncoded,
          video_key_frames_decoded: summary.videoKeyFramesDecoded,
          video_key_frames_encoded: summary.videoKeyFramesEncoded,
          video_inbound_ssrc: summary.videoInboundSsrc,
          video_outbound_ssrc: summary.videoOutboundSsrc,
          ...this.videoTrackDiagnostics(),
        },
        selectedCandidatePairId: summary.candidatePairId,
        statsIntervalMs: summary.statsIntervalMs,
        restartAttempt: this.restartAttempt,
        restartAttemptId: this.restartAttemptId,
        priority: 'low',
      });
    }
  }

  /** Состояние MediaStreamTrack помогает отличить RTP-проблему от остановки трека. */
  private videoTrackDiagnostics(): Record<string, unknown> {
    const local = this.localStream?.getVideoTracks()[0] ?? null;
    const remote = this.remoteStream.getVideoTracks()[0] ?? null;
    const receiver = this.pc.getReceivers().find((item) => item.track?.kind === 'video');
    const sender = this.pc.getSenders().find((item) => item.track?.kind === 'video');
    return {
      local_video_track_state: local?.readyState ?? null,
      local_video_track_enabled: local?.enabled ?? null,
      local_video_track_muted: local?.muted ?? null,
      sender_video_track_state: sender?.track?.readyState ?? null,
      remote_video_track_state: remote?.readyState ?? receiver?.track?.readyState ?? null,
      remote_video_track_enabled: remote?.enabled ?? receiver?.track?.enabled ?? null,
      remote_video_track_muted: remote?.muted ?? receiver?.track?.muted ?? null,
    };
  }

  /* ---------------- ICE recovery ---------------- */

  private handleConnectionState(state: RTCPeerConnectionState): void {
    const previous = this.currentConnectionState;
    this.currentConnectionState = state;
    this.options.onConnectionState(state);

    if (previous !== state) {
      this.telemetry?.event('ice_state_changed', {
        details: { from: previous, to: state },
        priority: 'normal',
        restartAttempt: this.restartAttempt,
        restartAttemptId: this.restartAttemptId,
      });
    }

    this.recovery.handleConnectionState(state);
  }

  private onIceRestartAttempt(info: IceAttemptInfo): void {
    this.restartAttempt = info.attempt;
    this.restartAttemptId = info.attemptId;
    this.telemetry?.event('ice_restart_attempt', {
      details: {
        reason: info.reason,
        max_attempts: info.maxAttempts,
        ice_connection_state: this.pc.iceConnectionState,
        connection_state: this.pc.connectionState,
      },
      restartAttempt: info.attempt,
      restartAttemptId: info.attemptId,
      statsIntervalMs: this.config.statsRestartIntervalMs,
    });
    // Новая попытка — чаще опрашиваем статистику, чтобы видеть восстановление.
    if (this.statsStarted) this.scheduleStatsPolling(0);
    this.negotiator.requestIceRestart(info.reason);
  }

  /**
   * Попытка ICE restart не удалась (таймаут или исключение restartIce).
   * Событие пишется на каждую неудачную попытку: по нему видно, была ли
   * следующая или восстановление исчерпано.
   */
  private onIceAttemptFailed(info: IceAttemptFailedInfo): void {
    this.telemetry?.event('ice_restart_failed', {
      details: {
        error: info.error,
        attempt: info.attempt,
        will_retry: info.willRetry,
        reason: info.reason,
        restart_reason: this.negotiator.getRestartReason(),
        connection_state: this.pc.connectionState,
        ice_connection_state: this.pc.iceConnectionState,
      },
      restartAttempt: info.attempt,
      restartAttemptId: info.attemptId,
      statsIntervalMs: this.config.statsRestartIntervalMs,
    });
  }

  private onIceRecoverySucceeded(info: IceRecoveredInfo): void {
    this.telemetry?.event('ice_restart_succeeded', {
      details: {
        attempts: info.attempts,
        downtime_ms: info.downtimeMs,
        reason: info.reason,
        connection_state: this.pc.connectionState,
      },
      restartAttempt: info.attempts,
      restartAttemptId: info.lastAttemptId,
    });
    this.restartAttempt = 0;
    this.restartAttemptId = null;
  }

  private onIceRecoveryExhausted(info: IceExhaustedInfo): void {
    this.telemetry?.event('ice_restart_exhausted', {
      details: {
        attempts: info.attempts,
        reason: info.reason,
        last_error: info.lastError,
        connection_state: this.pc.connectionState,
        ice_connection_state: this.pc.iceConnectionState,
      },
      restartAttempt: info.attempts,
      restartAttemptId: info.lastAttemptId,
    });

    const message = this.describeRecoveryFailure(info);
    this.options.onError(message);
    this.options.onConnectionRecoveryFailed?.(message);
    this.restartAttempt = 0;
    this.restartAttemptId = null;
  }

  private describeRecoveryFailure(info: IceExhaustedInfo): string {
    if (info.reason === 'ice_restart_disabled') {
      return t('media.iceDisabled');
    }
    const attemptsText = `${info.attempts} ${pluralize(info.attempts, t('media.attemptOne'), t('media.attemptFew'), t('media.attemptMany'))}`;
    const last = info.lastError ? ` (${info.lastError})` : '';
    return t('media.iceFailed', { attempts: attemptsText, last });
  }

  /* ---------------- внутреннее ---------------- */

  private sendSignal(payload: NegotiationSignal): void {
    try {
      this.options.sendSignal(payload as SignalPayload);
    } catch (error) {
      this.options.onError(error instanceof Error ? error.message : t('media.signalFailed'));
    }
  }

  private ensureLocalStream(): MediaStream {
    if (!this.localStream) this.localStream = new MediaStream();
    return this.localStream;
  }

  /**
   * Почему недоступен захват медиа. Браузеры отдают navigator.mediaDevices
   * только в защищённом контексте: https, localhost или 127.0.0.1. По адресу
   * http://<локальный IP> (например, с телефона в той же сети) API отсутствует —
   * это самая частая причина «звонок не работает с мобильного».
   */
  private static describeMediaUnavailable(): string {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      return t('media.httpsOnly');
    }
    return t('media.noCapture');
  }

  private async acquireMedia(withVideo: boolean): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(CallSession.describeMediaUnavailable());
    }

    const audio = await this.openAudio();

    if (!withVideo) {
      return new MediaStream(audio.getAudioTracks());
    }

    try {
      const video = await navigator.mediaDevices.getUserMedia({ video: true });
      const stream = new MediaStream();
      for (const track of audio.getTracks()) stream.addTrack(track);
      for (const track of video.getTracks()) stream.addTrack(track);
      return stream;
    } catch (error) {
      // Видеозвонок деградируем до аудио, если камеры нет или она запрещена.
      this.options.onError(t('media.cameraFallback'));
      void error;
      return new MediaStream(audio.getAudioTracks());
    }
  }

  /**
   * Открывает микрофон с учётом выбранного пользователем устройства.
   * Если сохранённое устройство исчезло (отключили гарнитуру), забываем выбор и
   * берём системный микрофон по умолчанию — звонок не должен падать из-за этого.
   */
  private async openAudio(micId: string | null = rememberedMicId()): Promise<MediaStream> {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: audioTrackConstraints(micId) });
    } catch (error) {
      if (micId && shouldFallbackToDefaultMic(error)) {
        rememberMicId(null);
        this.options.onError(t('media.micFallback'));
        return navigator.mediaDevices.getUserMedia({ audio: audioTrackConstraints(null) });
      }
      throw new Error(describeMediaError(error));
    }
  }

  /**
   * Переключает микрофон прямо во время звонка. Используется RTCRtpSender.
   * replaceTrack: он меняет дорожку без повторного согласования SDP, поэтому
   * собеседник не слышит разрыва.
   */
  async switchMicrophone(deviceId: string | null): Promise<void> {
    if (this.closed) return;

    const audio = await this.openAudio(deviceId);
    const [newTrack] = audio.getAudioTracks();
    if (!newTrack) throw new Error(t('media.micTrackFailed'));

    const sender = this.pc.getSenders().find((item) => item.track?.kind === 'audio');
    if (sender) {
      await sender.replaceTrack(newTrack);
    } else {
      // Аудиодорожки ещё не было (например, звонок начали без микрофона) —
      // addTrack вызовет renegotiation, perfect negotiation её обработает.
      const stream = this.ensureLocalStream();
      stream.addTrack(newTrack);
      this.pc.addTrack(newTrack, stream);
      this.options.onLocalStream(stream);
      rememberMicId(deviceId);
      return;
    }

    const stream = this.ensureLocalStream();
    for (const oldTrack of stream.getAudioTracks()) {
      stream.removeTrack(oldTrack);
      oldTrack.stop();
    }
    stream.addTrack(newTrack);
    rememberMicId(deviceId);

    this.options.onLocalStream(stream);
  }

  private async attachPreparedTracks(): Promise<void> {
    const stream = this.localStream;
    if (!stream) return;
    for (const track of stream.getTracks()) {
      const alreadyAdded = this.pc.getSenders().some((sender) => sender.track === track);
      if (alreadyAdded) continue;
      this.pc.addTrack(track, stream);
    }
  }
}
