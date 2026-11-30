import { WarningIcon } from '@phosphor-icons/react';

import type { ApiError } from '@/lib/api-error';

/**
 * Why a send didn't land. `unknown` means the server never answered for sure: the admin checks
 * the connection and sends again with the same key, which can't apply twice (KNOWN-PROBLEMS P8).
 */
export function SendProblem({
  problem,
}: {
  problem: { error: ApiError; unknown: boolean } | null;
}) {
  if (!problem) return null;
  const conflict = problem.error.field('domain') === 'IDEMPOTENCY_CONFLICT';
  return (
    <div className="notice n-warn" role="alert">
      <WarningIcon size={18} aria-hidden="true" />
      <div>
        <b>
          {problem.unknown
            ? "We couldn't confirm it went through"
            : conflict
              ? 'The first try may have gone through'
              : "It didn't go through"}
        </b>
        <p>
          {problem.unknown
            ? 'Check your connection, then send again. It won’t apply twice.'
            : conflict
              ? 'Close this, check the page for the change, and start again if it isn’t there.'
              : problem.error.message}
        </p>
      </div>
    </div>
  );
}
