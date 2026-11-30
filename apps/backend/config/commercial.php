<?php

return [
    'capacity' => ['minimum' => 1, 'maximum' => 100],
    'deferred_cod_maximum' => 50000,
    // Parcel fees, the conversion rate and the Deferred-COD premium are bounded by the Administrator
    // pricing policy (App\Models\PricingPolicy), not by configuration.
    'ratings' => ['score_minimum' => 1, 'score_maximum' => 5, 'comment_maximum' => 1000, 'edit_days' => 7],
    'verification' => ['minutes' => 15, 'attempts' => 5],
];
