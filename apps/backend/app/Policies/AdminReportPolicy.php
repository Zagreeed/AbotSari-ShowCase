<?php

namespace App\Policies;

use App\Enums\ReportStatus;
use App\Models\AdminReport;
use App\Models\User;

/**
 * Drafts belong to the administrator writing them. Once a report is built (or building) every
 * administrator can read and download it; only its author edits, retries or deletes it.
 */
class AdminReportPolicy
{
    public function view(User $user, AdminReport $report): bool
    {
        return $report->status !== ReportStatus::Draft || $this->owns($user, $report);
    }

    /** Drafts and failed builds stay editable; editing a failed one turns it back into a draft. */
    public function update(User $user, AdminReport $report): bool
    {
        return $this->owns($user, $report) && in_array($report->status, [ReportStatus::Draft, ReportStatus::Failed], true);
    }

    /** The author only. Status is the service's call: a replayed request gets its first answer, a second build a 409. */
    public function generate(User $user, AdminReport $report): bool
    {
        return $this->owns($user, $report);
    }

    public function delete(User $user, AdminReport $report): bool
    {
        return $this->update($user, $report);
    }

    public function download(User $user, AdminReport $report): bool
    {
        return $report->status === ReportStatus::Ready && $report->private_file_id !== null;
    }

    private function owns(User $user, AdminReport $report): bool
    {
        return (int) $report->created_by_user_id === (int) $user->id;
    }
}
