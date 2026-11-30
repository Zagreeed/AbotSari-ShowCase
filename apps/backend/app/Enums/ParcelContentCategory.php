<?php

namespace App\Enums;

/** What a parcel holds, as the shopper declares it at booking time. */
enum ParcelContentCategory: string
{
    case Documents = 'documents';
    case ClothingAccessories = 'clothing_accessories';
    case ShoesBags = 'shoes_bags';
    case ElectronicsGadgets = 'electronics_gadgets';
    case BeautyPersonalCare = 'beauty_personal_care';
    case HealthSupplements = 'health_supplements';
    case HomeKitchen = 'home_kitchen';
    case ToysBooksHobbies = 'toys_books_hobbies';
    case PackagedFoodDrinks = 'packaged_food_drinks';
    case Other = 'other';
}
