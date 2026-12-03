<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\EntryController;
use App\Http\Controllers\JournalController;
use App\Http\Controllers\VatController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'user']);
    Route::patch('/user', [AuthController::class, 'update']);
    Route::get('/comptes', [AccountController::class, 'index']);
    Route::post('/comptes', [AccountController::class, 'store']);
    Route::put('/comptes/{account}', [AccountController::class, 'update']);
    Route::delete('/comptes/{account}', [AccountController::class, 'destroy']);
    Route::get('/journaux', [JournalController::class, 'index']);
    Route::get('/ecritures', [EntryController::class, 'index']);
    Route::post('/ecritures', [EntryController::class, 'store']);
    Route::get('/ecritures/{entry}', [EntryController::class, 'show']);
    Route::put('/ecritures/{entry}', [EntryController::class, 'update']);
    Route::delete('/ecritures/{entry}', [EntryController::class, 'destroy']);
    Route::get('/declarations-tva', [VatController::class, 'index']);
    Route::post('/declarations-tva', [VatController::class, 'store']);
});
