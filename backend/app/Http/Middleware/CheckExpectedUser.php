<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class CheckExpectedUser
{
    public function handle(Request $request, Closure $next): Response
    {
        $expected = $request->header('X-Konta-Expected-User');
        if ($expected !== null && $expected !== (string) $request->user()->getRawOriginal('id')) {
            return response()->json([
                'message' => 'La session a changé. Vérifiez le compte connecté avant de continuer.',
                'code' => 'SESSION_CHANGED',
            ], 409);
        }

        return $next($request);
    }
}
