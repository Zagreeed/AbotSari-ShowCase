<?php

namespace App\Http\Requests\Booking\Concerns;

use Illuminate\Validation\Validator;

trait RejectsClientPricedReimbursement
{
    /** @return list<callable(Validator): void> */
    public function after(): array
    {
        return [function (Validator $validator): void {
            foreach ($this->forbiddenReimbursementFields() as $field) {
                if ($this->exists($field)) {
                    $validator->errors()->add($field, "The {$field} field is prohibited.");
                }
            }
        }];
    }

    /** @return list<string> */
    private function forbiddenReimbursementFields(): array
    {
        return [
            'amount',
            'submitted_amount',
            'expected_amount',
            'conversion_rate',
            'conversion_fee',
            'total_due',
            'allocations',
            'principal_amount',
            'digital_reimbursement_total',
            'digital_conversion_fee',
            'conversion_rate_snapshot',
            'currency',
            'reimbursement_method',
            'payment_methods',
            'portions',
            'cash_amount',
            'digital_amount',
            'partial_amount',
            'rate',
            'fee',
            'total',
        ];
    }
}
