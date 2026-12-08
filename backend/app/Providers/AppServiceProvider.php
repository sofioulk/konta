<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $tooManyRequests = fn (Request $request, array $headers) => response()->json(
            ['message' => 'Trop de tentatives. Réessayez plus tard.'],
            429,
            $headers,
        );

        RateLimiter::for('login-ip', fn (Request $request) => Limit::perMinute(30)
            ->by('login-ip:'.$request->ip())->response($tooManyRequests));

        RateLimiter::for('registration', fn (Request $request) => Limit::perMinute(3)
            ->by('registration:'.$request->ip())->response($tooManyRequests));
    }
}
