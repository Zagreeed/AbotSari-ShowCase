<?php

namespace App\Data;

final readonly class StoreEligibilityResult
{
    /** @param list<string> $reasons */
    public function __construct(public bool $isBookable, public array $reasons) {}
}
