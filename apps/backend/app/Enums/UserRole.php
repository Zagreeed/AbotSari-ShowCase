<?php

namespace App\Enums;

enum UserRole: string
{
    case Shopper = 'shopper';
    case StoreOwner = 'store_owner';
    case Administrator = 'administrator';
}
