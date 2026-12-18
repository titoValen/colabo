<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\EventController;
use App\Http\Controllers\Api\GroupController;
use App\Http\Controllers\Api\MessageController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OnboardingController;
use App\Http\Controllers\Api\PollController;
use App\Http\Controllers\Api\PresenceController;
use App\Http\Controllers\Api\PushSubscriptionController;
use App\Http\Controllers\Api\PasswordController;
use App\Http\Controllers\Api\ProfileController;
use App\Http\Controllers\Api\TaskController;
use Illuminate\Support\Facades\Route;

Route::post('/register', [AuthController::class, 'register']);
Route::post('/login', [AuthController::class, 'login']);

Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
Route::post('/reset-password', [AuthController::class, 'resetPassword']);

Route::middleware('auth:sanctum')->group(function () {
  Route::post('/logout', [AuthController::class, 'logout']);
  Route::delete('/account', [AuthController::class, 'destroyAccount']);
  Route::get('/me', [AuthController::class, 'me']);
  Route::patch('/profile', [ProfileController::class, 'update']);
  Route::put('/password', [PasswordController::class, 'update'])->middleware('throttle:5,1');
  Route::post('/onboarding', [OnboardingController::class, 'store']);

  Route::apiResource('events', EventController::class);
  Route::patch('/events/{event}/attendance', [EventController::class, 'attendance']);
  Route::patch('/events/{event}/position', [EventController::class, 'position']);

  Route::get('/groups/{group}/tasks', [TaskController::class, 'index']);
  Route::post('/tasks', [TaskController::class, 'store']);
  Route::get('/tasks/{task}', [TaskController::class, 'show']);
  Route::patch('/tasks/{task}', [TaskController::class, 'update']);
  Route::delete('/tasks/{task}', [TaskController::class, 'destroy']);
  Route::patch('/tasks/{task}/position', [TaskController::class, 'position']);
  Route::post('/tasks/{task}/subtasks', [TaskController::class, 'storeSubtask']);
  Route::patch('/tasks/{task}/subtasks/reorder', [TaskController::class, 'reorderSubtasks']);
  Route::patch('/subtasks/{subtask}', [TaskController::class, 'updateSubtask']);
  Route::delete('/subtasks/{subtask}', [TaskController::class, 'destroySubtask']);

  Route::get('/groups/{group}/polls', [PollController::class, 'index']);
  Route::post('/groups/{group}/polls', [PollController::class, 'store']);
  Route::get('/polls/{poll}', [PollController::class, 'show']);
  Route::patch('/polls/{poll}', [PollController::class, 'update']);
  Route::post('/polls/{poll}/votes', [PollController::class, 'vote']);
  Route::delete('/polls/{poll}/votes', [PollController::class, 'removeVote']);
  Route::patch('/polls/{poll}/complete', [PollController::class, 'complete']);

  Route::apiResource('groups', GroupController::class)->only(['index', 'store', 'show', 'update', 'destroy']);
  Route::post('/groups/{group}/images', [GroupController::class, 'storeImages']);

  Route::post('/messages', [MessageController::class, 'store']);

  Route::get('/dashboard/summary', [DashboardController::class, 'summary']);
  Route::get('/dashboard/search', [DashboardController::class, 'search']);
});
