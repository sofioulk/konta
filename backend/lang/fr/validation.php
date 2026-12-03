<?php

return [
    'required' => 'Le champ :attribute est requis.',
    'string' => 'Le champ :attribute doit être du texte.',
    'integer' => 'Le champ :attribute doit être un entier.',
    'array' => 'Le champ :attribute doit être une liste.',
    'list' => 'Le champ :attribute doit être une liste ordonnée.',
    'email' => 'L’adresse e-mail est invalide.',
    'date_format' => 'La date du champ :attribute est invalide.',
    'after_or_equal' => 'La date du champ :attribute est trop ancienne.',
    'before_or_equal' => 'La date du champ :attribute est trop récente.',
    'confirmed' => 'La confirmation du mot de passe ne correspond pas.',
    'regex' => 'Le format du champ :attribute est invalide.',
    'in' => 'La valeur du champ :attribute est invalide.',
    'exists' => 'La référence du champ :attribute est introuvable ou non autorisée.',
    'unique' => 'La valeur du champ :attribute existe déjà.',
    'min' => ['string' => 'Le champ :attribute doit contenir au moins :min caractères.', 'array' => 'Le champ :attribute doit contenir au moins :min éléments.', 'numeric' => 'Le champ :attribute doit être au moins :min.'],
    'max' => ['string' => 'Le champ :attribute dépasse :max caractères.', 'numeric' => 'Le champ :attribute dépasse la limite autorisée.'],
    'attributes' => [
        'name' => 'nom', 'nom' => 'nom', 'email' => 'adresse e-mail', 'password' => 'mot de passe',
        'numeroCompte' => 'numéro de compte', 'libelleCompte' => 'libellé du compte', 'typeCompte' => 'type de compte',
        'dateEcriture' => 'date de l’écriture', 'reference' => 'référence', 'libelleEcriture' => 'libellé de l’écriture',
        'journalId' => 'journal', 'lignes' => 'lignes', 'lignes.*' => 'ligne',
        'lignes.*.compteId' => 'compte', 'lignes.*.ordre' => 'ordre de la ligne',
        'periodeDebut' => 'début de période', 'periodeFin' => 'fin de période',
    ],
];
