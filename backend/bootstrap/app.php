<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Http\Exceptions\HttpResponseException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->redirectGuestsTo(fn () => null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
        $exceptions->respond(function (Response $response, Throwable $exception, Request $request) {
            // Keep deliberate safe responses (including accounting-read 503s),
            // but never send framework debug diagnostics through the API.
            if (! $request->is('api/*') || $exception instanceof HttpResponseException) {
                return $response;
            }
            $status = $response->getStatusCode();
            if ($status >= 500) {
                return response()->json(['message' => 'Le serveur est momentanément indisponible.'], $status,
                    $exception instanceof HttpExceptionInterface ? $exception->getHeaders() : []);
            }
            if ($exception instanceof HttpExceptionInterface) {
                $message = in_array($status, [409, 412, 422, 428], true)
                    ? $exception->getMessage() : '';
                return response()->json(['message' => $message ?: 'La requête ne peut pas être traitée.'],
                    $status, $exception->getHeaders());
            }
            return $response;
        });
    })->create();
