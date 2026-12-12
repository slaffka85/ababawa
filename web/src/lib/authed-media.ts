import { useEffect, useState } from 'react';
import { fetchAuthedBlob } from './api';

const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

/** Путь к файлу на нашем API. Внешние http(s)-адреса сюда не попадают. */
export function storedBlobPath(src: string): string | null {
  const marker = '/api/v1/blobs/';
  const index = src.indexOf(marker);
  if (index < 0) return null;
  return src.slice(index);
}

function load(path: string): Promise<string> {
  const pending = inflight.get(path);
  if (pending) return pending;
  const task = fetchAuthedBlob(path)
    .then((blob) => {
      const url = URL.createObjectURL(blob);
      cache.set(path, url);
      return url;
    })
    .finally(() => {
      inflight.delete(path);
    });
  inflight.set(path, task);
  return task;
}

/** Адрес для <img>: внешний URL как есть, свой файл — через токен. */
export function useAuthedMedia(src: string | null | undefined): string | null {
  const stored = src ? storedBlobPath(src) : null;
  const [url, setUrl] = useState<string | null>(() => {
    if (!src) return null;
    if (!stored) return src;
    return cache.get(stored) ?? null;
  });

  useEffect(() => {
    if (!src) {
      setUrl(null);
      return;
    }
    if (!stored) {
      setUrl(src);
      return;
    }
    const hit = cache.get(stored);
    if (hit) {
      setUrl(hit);
      return;
    }
    let cancel = false;
    load(stored)
      .then((objectUrl) => {
        if (!cancel) setUrl(objectUrl);
      })
      .catch(() => {
        if (!cancel) setUrl(null);
      });
    return () => {
      cancel = true;
    };
  }, [src, stored]);

  return url;
}
