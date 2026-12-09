<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\EntryController;
use App\Http\Controllers\JournalController;
use App\Http\Controllers\RegistreController;
use App\Http\Controllers\VatController;
use App\Http\Middleware\CheckExpectedUser;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register'])->middleware('throttle:registration');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login-ip');

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/user', [AuthController::class, 'user']);

    Route::middleware(CheckExpectedUser::class)->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/comptes', [AccountController::class, 'index']);
        Route::get('/journaux', [JournalController::class, 'index']);
        Route::get('/registre', [RegistreController::class, 'index']);
        Route::get('/ecritures', [EntryController::class, 'index']);
        Route::get('/ecritures/{entry}', [EntryController::class, 'show']);
        Route::get('/declarations-tva', [VatController::class, 'index']);
        Route::patch('/user', [AuthController::class, 'update']);
        Route::post('/comptes', [AccountController::class, 'store']);
        Route::put('/comptes/{account}', [AccountController::class, 'update']);
        Route::delete('/comptes/{account}', [AccountController::class, 'destroy']);
        Route::post('/ecritures', [EntryController::class, 'store']);
        Route::put('/ecritures/{entry}', [EntryController::class, 'update']);
        Route::delete('/ecritures/{entry}', [EntryController::class, 'destroy']);
        Route::post('/ecritures/{entry}/valider', [EntryController::class, 'validateEntry']);
        Route::post('/ecritures/{entry}/contrepasser', [EntryController::class, 'reverse']);
        Route::post('/declarations-tva', [VatController::class, 'store']);
    });
});
