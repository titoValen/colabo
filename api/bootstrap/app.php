<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Illuminate\Http\Request;
use Illuminate\Foundation\Configuration\Middleware;

// Configuración principal de la aplicación y del manejo global de excepciones.
return Application::configure(basePath: dirname(__DIR__))
  ->withRouting(
    web: __DIR__.'/../routes/web.php',
    api: __DIR__.'/../routes/api.php',
    commands: __DIR__.'/../routes/console.php',
    health: '/up'
  )
  ->withMiddleware(function (Middleware $middleware): void {
    $middleware->statefulApi();
  })
  ->withExceptions(function (Exceptions $exceptions): void {
    // Convierte las excepciones de las rutas API en respuestas JSON controladas.
    $exceptions->render(function (Throwable $e, Request $request) {
      // Las rutas web mantienen el manejo de errores normal de Laravel.
      if (! $request->is('api/*')) {
        return null;
      }

      // Laravel ya conoce cómo devolver los errores de validación por campo.
      if ($e instanceof ValidationException) {
        return null;
      }

      // Una sesión inválida siempre se comunica como 401, sin detalles internos.
      if ($e instanceof AuthenticationException) {
        return response()->json([
          'message' => 'Tu sesión venció. Vuelve a iniciar sesión.',
          'code' => 'unauthenticated',
        ], 401);
      }

      // Mantiene códigos HTTP conocidos, pero reemplaza sus mensajes por textos seguros.
      if ($e instanceof HttpExceptionInterface) {
        $status = $e->getStatusCode();
        $mensajes = [
          403 => 'No tienes permiso para hacer esto.',
          404 => 'No encontramos lo que buscabas.',
          429 => 'Hiciste demasiados intentos. Espera un momento.',
        ];

        return response()->json([
          'message' => $mensajes[$status]
            ?? 'No pudimos completar la solicitud. Intenta de nuevo.',
          'code' => 'request_error',
        ], $status);
      }

      // Los detalles quedan registrados en el servidor, nunca en la respuesta al cliente.
      report($e); // el detalle real queda en storage/logs

      // Las excepciones de base de datos reciben un estado específico para permitir reintentos.
      $esBaseDeDatos = $e instanceof QueryException;

      // Todas las demás excepciones reciben un mensaje genérico para no filtrar credenciales,
      // consultas SQL, rutas internas ni trazas de ejecución.
      return response()->json([
        'message' => $esBaseDeDatos
          ? 'El servicio no está disponible en este momento. Intenta de nuevo en unos minutos.'
          : 'Ocurrió un error inesperado. Intenta de nuevo.',
        'code' => $esBaseDeDatos ? 'service_unavailable' : 'server_error',
      ], $esBaseDeDatos ? 503 : 500);
    });
  })
  ->create();
