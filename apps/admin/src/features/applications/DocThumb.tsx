import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, type ReactNode } from 'react';

import { Storefront } from '@/components/Storefront';

import { type Application, documentQuery } from './api';

/**
 * A private document as an object URL: streamed with the token, never cached, and revoked as soon
 * as nothing shows it (KNOWN-PROBLEMS P7).
 */
export function useDocumentUrl(appId: number, docId: number, size?: 'thumb') {
  const query = useQuery(documentQuery(appId, docId, size));
  // ponytail: one object URL per blob; StrictMode's double render can leak one in development only.
  const src = useMemo(
    () => (query.data ? URL.createObjectURL(query.data) : undefined),
    [query.data],
  );
  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );
  return { ...query, src };
}

/** A small preview of a document; `fallback` shows while it loads or when it can't. */
export function DocThumb({
  appId,
  docId,
  alt,
  className,
  fallback,
}: {
  appId: number;
  docId: number;
  alt: string;
  className?: string;
  fallback: ReactNode;
}) {
  const { src } = useDocumentUrl(appId, docId, 'thumb');
  return src ? <img className={className} src={src} alt={alt} /> : fallback;
}

/** The store photo the owner sent, or the drawn storefront until it loads (or when there is none). */
export function StorePhoto({
  app,
  width,
}: {
  app: Pick<Application, 'id' | 'name' | 'documents'>;
  width: number;
}) {
  const photo = app.documents?.findLast(
    (d) => d.document_type === 'store_photo',
  );
  const drawn = <Storefront seed={app.id} width={width} />;
  return photo ? (
    <DocThumb
      appId={app.id}
      docId={photo.id}
      alt={`${app.name} store photo`}
      className="sphoto"
      fallback={drawn}
    />
  ) : (
    drawn
  );
}
