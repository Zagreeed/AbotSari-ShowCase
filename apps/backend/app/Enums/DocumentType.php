<?php

namespace App\Enums;

enum DocumentType: string
{
    case BusinessPermit = 'business_permit';
    case GovernmentId = 'government_id';
    case BarangayClearance = 'barangay_clearance';
    case StorePhoto = 'store_photo';
}
