<?php

namespace App\Services\Admin;

use App\Actions\Support\RunIdempotently;
use App\Exceptions\BusinessRuleException;
use App\Models\CreditPlan;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;

final class CreditPlanManagementService
{
    public function __construct(private RunIdempotently $idempotency, private AdminActivityRecorder $activity) {}

    public function create(User $administrator, array $attributes, string $key): CreditPlan
    {
        /** @var CreditPlan $result */
        $result = $this->idempotency->model($administrator, 'admin.credit-plan.create', $key, $attributes, function () use ($administrator, $attributes): CreditPlan {
            return DB::transaction(function () use ($administrator, $attributes): CreditPlan {
                try {
                    $plan = CreditPlan::create($attributes);
                } catch (UniqueConstraintViolationException) {
                    throw new BusinessRuleException('CREDIT_PLAN_CODE_CONFLICT', 'A credit plan with this code already exists.', 409);
                }
                $this->activity->audit($administrator, $plan, 'credit_plan.created');

                return $plan;
            });
        });

        return $result;
    }

    public function update(User $administrator, CreditPlan $plan, array $attributes): CreditPlan
    {
        return DB::transaction(function () use ($administrator, $plan, $attributes): CreditPlan {
            $locked = CreditPlan::query()->withTrashed()->lockForUpdate()->findOrFail($plan->id);
            $before = $locked->only(array_keys($attributes));
            $locked->update($attributes);
            $changed = array_keys($locked->getChanges());
            $fields = array_values(array_intersect(array_keys($attributes), $changed));
            $this->activity->audit($administrator, $locked, 'credit_plan.updated', $fields === [] ? [] : [
                'before' => array_intersect_key($before, array_flip($fields)),
                'after' => $locked->only($fields),
            ]);

            return $locked;
        });
    }

    public function setActive(User $administrator, CreditPlan $plan, bool $active, string $key): CreditPlan
    {
        /** @var CreditPlan $result */
        $result = $this->idempotency->model(
            $administrator,
            $active ? 'admin.credit-plan.activate' : 'admin.credit-plan.deactivate',
            $key,
            ['credit_plan_id' => $plan->id, 'is_active' => $active],
            function () use ($administrator, $plan, $active): CreditPlan {
                $locked = CreditPlan::query()->withTrashed()->lockForUpdate()->findOrFail($plan->id);
                if ($active && $locked->trashed()) {
                    throw new BusinessRuleException('CREDIT_PLAN_DELETED', 'A deleted credit plan cannot be activated.', 409);
                }
                $locked->update(['is_active' => $active]);
                $this->activity->audit(
                    $administrator,
                    $locked,
                    $active ? 'credit_plan.activated' : 'credit_plan.deactivated',
                );

                return $locked;
            },
        );

        return $result;
    }
}
