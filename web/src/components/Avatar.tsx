import { useEffect, useState } from 'react';
import { avatarStyle, getInitials } from '../lib/format';
import { useAuthedMedia } from '../lib/authed-media';
import type { User } from '../lib/types';

interface AvatarProps {
  id: string;
  name: string;
  size?: number;
  /** Зелёная точка presence (только для собеседников). */
  online?: boolean;
  /** Жёлтая точка: собеседник в сети, но отошёл. */
  away?: boolean;
  className?: string;
  /** Фото профиля. Если адрес не загрузится, остаются инициалы. */
  src?: string | null;
}

export function Avatar({ id, name, size = 44, online, away, className, src }: AvatarProps) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  const resolved = useAuthedMedia(src);
  const photo = resolved && !broken ? resolved : null;

  return (
    <span
      className={className ? `avatar ${className}` : 'avatar'}
      style={{ ...avatarStyle(id), width: size, height: size, fontSize: Math.max(12, Math.round(size / 2.6)) }}
      aria-hidden="true"
    >
      {photo ? (
        <img className="avatar__photo" src={photo} alt="" onError={() => setBroken(true)} />
      ) : (
        getInitials(name)
      )}
      {online ? <span className="avatar__dot" /> : away ? <span className="avatar__dot avatar__dot--away" /> : null}
    </span>
  );
}

function Face({ src }: { src: string }) {
  const url = useAuthedMedia(src);
  if (!url) return null;
  return <img className="avatar-stack__face" src={url} alt="" />;
}

type GroupPerson = Pick<User, 'id' | 'nickname' | 'avatar_url'>;

interface GroupAvatarProps {
  id: string;
  name: string;
  people: GroupPerson[];
  size?: number;
}

/** Кружок группы: два фото участников, иначе обычный аватар. */
export function GroupAvatar({ id, name, people, size = 44 }: GroupAvatarProps) {
  const faces = people.filter((person) => person.avatar_url);
  if (faces.length === 0) {
    return <Avatar id={id} name={name} size={size} />;
  }
  if (faces.length === 1) {
    const person = faces[0]!;
    return <Avatar id={person.id} name={person.nickname} src={person.avatar_url} size={size} />;
  }

  return (
    <span className="avatar-stack" style={{ width: size, height: size }} aria-hidden="true">
      {faces.slice(0, 2).map((person) => (
        <Face key={person.id} src={person.avatar_url ?? ''} />
      ))}
    </span>
  );
}
