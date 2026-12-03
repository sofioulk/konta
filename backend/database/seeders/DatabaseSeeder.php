<?php

namespace Database\Seeders;

use App\Models\User;
use App\Support\InitialLedger;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        User::query()->each(function (User $user) {
            InitialLedger::seed($user);
        });
    }
}
