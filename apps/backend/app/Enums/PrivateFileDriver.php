<?php

namespace App\Enums;

enum PrivateFileDriver: string
{
    case Local = 'local';
    case Cloudinary = 'cloudinary';
}
