import { useT } from '../../i18n';
import { VadBadge } from '../calls/VadBadge';
import { IconMic, IconPhoneOff, IconVideo } from '../Icons';

/**
 * Семейный чат — скриншот приложения. Звонок собран здесь:
 * фото мамы с сыном и папы стоят на месте видео, как во время разговора.
 */
const SHOT_REV = 'family-1';

export function AuthShowcase() {
  const { t } = useT();

  return (
    <section className="auth__showcase" aria-labelledby="auth-showcase-title">
      <p className="auth__showcase-kicker">Ababawa</p>
      <h2 className="auth__showcase-title" id="auth-showcase-title">
        {t('auth.slogan')}
      </h2>

      <div className="auth__shots">
        <figure className="auth__shot">
          <a
            className="auth__shot-link"
            href={`/screenshots/chat.png?v=${SHOT_REV}`}
            target="_blank"
            rel="noreferrer"
            title={t('showcase.openShot')}
          >
            <img
              className="auth__shot-image"
              src={`/screenshots/chat.png?v=${SHOT_REV}`}
              alt={t('showcase.chatAlt')}
              width={960}
              height={680}
              decoding="async"
            />
          </a>
          <figcaption className="auth__shot-caption">
            <h3>{t('showcase.chatTitle')}</h3>
            <p>{t('showcase.chatText')}</p>
          </figcaption>
        </figure>

        <figure className="auth__shot">
          <div className="auth-call" role="img" aria-label={t('showcase.callAlt')}>
            <div className="auth-call__stage">
              <img
                className="auth-call__remote"
                src="/screenshots/mama-son.jpg"
                alt=""
              />
              <span className="auth-call__badge auth-call__badge--mom">
                <VadBadge name={t('showcase.callMom')} level={0.72} speaking />
              </span>
              <div className="auth-call__pip">
                <img src="/avatars/papa.jpg" alt="" />
                <span className="auth-call__pip-name">
                  <VadBadge name={t('showcase.callDad')} level={0.12} speaking={false} />
                </span>
              </div>
            </div>
            <div className="auth-call__bar">
              <span className="auth-call__timer">0:02</span>
              <span className="auth-call__state">{t('call.qualityGood')}</span>
              <span className="auth-call__controls" aria-hidden="true">
                <span className="call-btn call-btn--round">
                  <IconMic size={22} />
                </span>
                <span className="call-btn call-btn--round call-btn--on">
                  <IconVideo size={22} />
                </span>
                <span className="call-btn call-btn--round call-btn--hangup">
                  <IconPhoneOff size={22} />
                </span>
              </span>
            </div>
          </div>
          <figcaption className="auth__shot-caption">
            <h3>{t('showcase.callTitle')}</h3>
            <p>{t('showcase.callText')}</p>
          </figcaption>
        </figure>
      </div>

      <p className="auth__note">{t('showcase.note')}</p>
    </section>
  );
}
