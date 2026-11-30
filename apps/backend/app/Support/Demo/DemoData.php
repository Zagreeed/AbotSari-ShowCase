<?php

namespace App\Support\Demo;

/** Static word lists for demo:seed. Every demo account's email ends in DOMAIN, which is what demo:remove finds. */
final class DemoData
{
    public const DOMAIN = 'demo.abotsari.test';

    public const FIRST_NAMES = [
        'Juan', 'Maria', 'Jose', 'Ana', 'Mark', 'Kristine', 'John Paul', 'Angelica', 'Christian', 'Mary Grace',
        'Jerome', 'Rhea', 'Ramil', 'Jessa', 'Carlo', 'Joy', 'Rodel', 'Lovely', 'Arnel', 'Princess',
        'Jayson', 'Cherry', 'Ronald', 'Marites', 'Allan', 'Gina', 'Noel', 'Liza', 'Dennis', 'Mylene',
        'Junrey', 'Kimberly', 'Ariel', 'Shiela', 'Rey', 'Jonalyn', 'Vincent', 'Hazel', 'Edgar', 'Rosalie',
    ];

    public const LAST_NAMES = [
        'Santos', 'Reyes', 'Cruz', 'Bautista', 'Ocampo', 'Garcia', 'Mendoza', 'Torres', 'Villanueva', 'Ramos',
        'Gonzales', 'Flores', 'Rivera', 'Aquino', 'Castillo', 'Dela Cruz', 'Navarro', 'Alcantara', 'Cabahug', 'Lim',
        'Tan', 'Ybanez', 'Pacquiao', 'Alfafara', 'Cuizon', 'Sanchez', 'Abella', 'Labra', 'Ouano', 'Rosales',
    ];

    public const STORE_OWNERS = ['Aling Nena', 'Mang Tonyo', 'Tita Merly', 'Kuya Ben', 'Lola Pacing', 'Ate Joy', 'Nanay Ising', 'Manong Lito',
        'Tiya Rosa', 'Kuya Jun', 'Ate Weng', 'Mang Caloy', 'Inday Bebe', 'Nang Doray', 'Dodong', 'Ate Lyn', 'Tatay Berto', 'Nang Fely',
        'Ate Mitch', 'Kuya Rommel', 'Lola Iska', 'Nang Elsa', 'Kuya Dante', 'Ate Cora', 'Mang Pido', 'Ate Tess', 'Nang Mila', 'Kuya Boy',
        'Ate Gemma', 'Mang Erning', 'Tita Baby', 'Kuya Nonoy'];

    public const STORE_SUFFIXES = ['Sari-Sari Store', 'Store', 'Mini Mart', 'Variety Store', 'Tindahan', 'General Merchandise'];

    /** [barangay code, barangay, city, latitude, longitude] Cebu City and Mandaue City centres, codes for reference only. */
    public const BARANGAYS = [
        ['730600041', 'Lahug', 'Cebu City', 10.3314, 123.8970],
        ['730600007', 'Banilad', 'Cebu City', 10.3506, 123.9059],
        ['730600003', 'Apas', 'Cebu City', 10.3404, 123.9063],
        ['730600029', 'Guadalupe', 'Cebu City', 10.3190, 123.8760],
        ['730600046', 'Mabolo', 'Cebu City', 10.3151, 123.9154],
        ['730600081', 'Talamban', 'Cebu City', 10.3677, 123.9159],
        ['730600053', 'Pardo', 'Cebu City', 10.2869, 123.8506],
        ['730600040', 'Labangon', 'Cebu City', 10.3007, 123.8812],
        ['730600085', 'Tisa', 'Cebu City', 10.3062, 123.8698],
        ['730600049', 'Mambaling', 'Cebu City', 10.2896, 123.8806],
        ['730600020', 'Capitol Site', 'Cebu City', 10.3167, 123.8917],
        ['730600044', 'Luz', 'Cebu City', 10.3197, 123.9077],
        ['730600037', 'Kasambagan', 'Cebu City', 10.3319, 123.9124],
        ['730600031', 'Hippodromo', 'Cebu City', 10.3134, 123.9075],
        ['730600032', 'Inayawan', 'Cebu City', 10.2698, 123.8639],
        ['730600015', 'Bulacao', 'Cebu City', 10.2837, 123.8445],
        ['730600062', 'Punta Princesa', 'Cebu City', 10.2953, 123.8699],
        ['730600036', 'Camputhaw', 'Cebu City', 10.3143, 123.9011],
        ['730600006', 'Bacayan', 'Cebu City', 10.3855, 123.9218],
        ['730600067', 'San Jose', 'Cebu City', 10.3812, 123.9109],
        ['731300022', 'Subangdaku', 'Mandaue City', 10.3220, 123.9268],
        ['731300026', 'Tipolo', 'Mandaue City', 10.3285, 123.9335],
        ['731300004', 'Basak', 'Mandaue City', 10.3576, 123.9537],
        ['731300010', 'Centro', 'Mandaue City', 10.3262, 123.9426],
        ['731300005', 'Cabancalan', 'Mandaue City', 10.3548, 123.9257],
        ['731300007', 'Canduman', 'Mandaue City', 10.3670, 123.9321],
        ['731300017', 'Maguikay', 'Mandaue City', 10.3402, 123.9404],
        ['731300013', 'Ibabao-Estancia', 'Mandaue City', 10.3357, 123.9445],
        ['731300016', 'Looc', 'Mandaue City', 10.3246, 123.9505],
        ['731300001', 'Alang-alang', 'Mandaue City', 10.3352, 123.9503],
        ['731300027', 'Umapad', 'Mandaue City', 10.3351, 123.9625],
        ['731300023', 'Tabok', 'Mandaue City', 10.3500, 123.9453],
    ];

    public const STREETS = ['Gorordo Ave', 'M.J. Cuenco Ave', 'Juan Luna Ave', 'A.S. Fortuna St', 'Banilad Rd', 'Salinas Dr', 'N. Bacalso Ave',
        'V. Rama Ave', 'P. Burgos St', 'H. Abellana St', 'U.N. Ave', 'Ouano Ave', 'Plaridel St', 'Katipunan St', 'Sitio Lower', 'Purok 3'];

    public const COURIERS = ['J&T Express', 'Shopee Xpress', 'LBC', 'Flash Express', 'Ninja Van', 'Lazada Logistics', 'GoGo Xpress', '2GO'];

    public const CONTENTS = ['clothing_accessories', 'shoes_bags', 'electronics_gadgets', 'beauty_personal_care', 'documents', 'home_kitchen', 'toys_books_hobbies', 'other'];

    public const DESCRIPTIONS = ['Shopee order', 'Lazada order', 'Phone case', 'Rubber shoes', 'School supplies', 'Skin care set',
        'Baby clothes', 'Phone charger', 'Kitchen tools', 'Books', 'Dress', 'Earphones', 'Vitamins', 'Toys for my kid'];

    /** [score, comment|null] picked by score. */
    public const REVIEWS = [
        5 => ['Salamat kaayo Ate! Safe ang akong parcel.', 'Very reliable, always open when I pick up.', 'Ok kaayo, paspas ang release.',
            'Super bait ng owner, highly recommended!', 'Convenient kaayo kay duol ra sa amo.', 'Smooth transaction, will book again.', null],
        4 => ['Good service, medyo dugay lang ang pag-confirm sa payment.', 'Ayos naman, sana mas mahaba ang store hours.',
            'Reliable, pero medyo puno ang store pag hapon.', 'Okay, safe ang parcel.', null],
        3 => ['Okay lang. Natagalan bago na-release.', 'Medyo mahirap hanapin ang store.', null],
        2 => ['Sarado pagbalik ko kahit open dapat.', 'Matagal mag-reply sa request.'],
        1 => ['Hindi na ako babalik, matagal ang release.'],
    ];

    public const DECLINE_REASONS = ['Puno na ang store karon, sorry.', 'Closed tomorrow for a family event.', 'Parcel too big for our shelf.'];

    public const CANCEL_REASONS = ['Changed my mind.', 'I will pick it up at the hub instead.', 'Wrong store selected.'];
}
