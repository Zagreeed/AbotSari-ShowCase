<?php

namespace App\Http\Requests\Admin;

use App\Http\Requests\Admin\Concerns\ScopesAnalytics;
use App\Services\Admin\AnalyticsScope;
use Illuminate\Validation\Validator;

/** An analytics range plus the filter bar (place, store status, shopper status, booking types). */
class AdminAnalyticsScopeRequest extends AdminAnalyticsRequest
{
    use ScopesAnalytics;

    public function rules(): array
    {
        return [...parent::rules(), ...$this->scopeRules()];
    }

    public function after(): array
    {
        return [...parent::after(), fn (Validator $validator) => $this->checkScope($validator)];
    }

    public function scope(): AnalyticsScope
    {
        return $this->analyticsScope($this->range());
    }
}
