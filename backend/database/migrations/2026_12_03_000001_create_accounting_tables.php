<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('numero_compte', 10);
            $table->string('libelle_compte');
            $table->string('type_compte', 30);
            $table->unique(['user_id', 'numero_compte']);
        });
        Schema::create('journals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('code_journal', 10);
            $table->string('libelle_journal');
            $table->string('type_journal', 30);
            $table->unique(['user_id', 'code_journal']);
        });
        Schema::create('entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('journal_id')->constrained('journals');
            $table->date('date_ecriture');
            $table->string('reference');
            $table->string('libelle_ecriture');
            $table->unique(['user_id', 'reference']);
            $table->index(['user_id', 'date_ecriture']);
        });
        Schema::create('entry_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('entry_id')->constrained('entries')->cascadeOnDelete();
            $table->foreignId('account_id')->constrained('accounts');
            $table->bigInteger('debit_centimes');
            $table->bigInteger('credit_centimes');
            $table->unsignedInteger('ordre');
        });
        Schema::create('vat_snapshots', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('periode_debut');
            $table->date('periode_fin');
            $table->bigInteger('tva_collectee_centimes');
            $table->bigInteger('tva_deductible_centimes');
            $table->bigInteger('montant_net_centimes');
            $table->timestamp('date_generation');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vat_snapshots');
        Schema::dropIfExists('entry_lines');
        Schema::dropIfExists('entries');
        Schema::dropIfExists('journals');
        Schema::dropIfExists('accounts');
    }
};
