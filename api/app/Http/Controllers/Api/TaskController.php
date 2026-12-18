<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Subtask;
use App\Models\Task;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class TaskController extends Controller
{
    private const STATUSES = ['pending', 'in_progress', 'completed', 'cancelled'];

    public function index(Request $request, int $group)
    {
        $this->ensureGroupMember($request->user(), $group);
        return response()->json(
            Task::where('group_id', $group)->with(['assignees', 'subtasks.assignees'])->orderBy('id')->get()
                ->map(fn (Task $task) => $this->present($task))
        );
    }

    public function store(Request $request)
    {
        $validated = $this->validateTask($request, true);
        $user = $request->user();
        $this->ensureGroupMember($user, $validated['group_id']);
        $assignees = $validated['assignee_ids'] ?? [];
        unset($validated['assignee_ids']);
        $task = DB::transaction(function () use ($validated, $assignees, $user) {
            $task = $user->tasks()->create($validated);
            $task->assignees()->sync($assignees);
            return $task;
        });
        return response()->json($this->present($task->fresh(['assignees', 'subtasks.assignees'])), 201);
    }

    public function show(Request $request, Task $task)
    {
        $this->ensureTaskMember($request->user(), $task);
        return response()->json($this->present($task->load(['assignees', 'subtasks.assignees'])));
    }

    public function update(Request $request, Task $task)
    {
        $this->ensureTaskMember($request->user(), $task);
        $validated = $this->validateTask($request, false);
        $assignees = $validated['assignee_ids'] ?? null;
        unset($validated['assignee_ids']);
        if (isset($validated['status']) && $validated['status'] === 'completed' && $task->subtasks()->where('status', '!=', 'completed')->exists()) {
            return response()->json(['message' => 'Completá o cancelá las subtareas antes de completar la tarea.'], 422);
        }
        $task->update($validated);
        if ($assignees !== null) $task->assignees()->sync($assignees);
        $this->syncCompletion($task->fresh());
        return response()->json($this->present($task->fresh(['assignees', 'subtasks.assignees'])));
    }

    public function destroy(Request $request, Task $task)
    {
        $this->ensureTaskMember($request->user(), $task);
        $task->delete();
        return response()->noContent();
    }

    public function position(Request $request, Task $task)
    {
        $this->ensureTaskMember($request->user(), $task);
        $data = $request->validate(['x' => ['required', 'numeric'], 'y' => ['required', 'numeric']]);
        $task->update(['position_x' => $data['x'], 'position_y' => $data['y']]);
        return response()->json(['position_x' => $task->position_x, 'position_y' => $task->position_y]);
    }

    public function storeSubtask(Request $request, Task $task)
    {
        $this->ensureTaskMember($request->user(), $task);
        $data = $this->validateSubtask($request, $task);
        $assignees = $data['assignee_ids'] ?? [];
        unset($data['assignee_ids']);
        $data['position'] = $data['position'] ?? (($task->subtasks()->max('position') ?? -1) + 1);
        $subtask = $task->subtasks()->create($data);
        $subtask->assignees()->sync($assignees);
        $this->syncCompletion($task->fresh());
        return response()->json($this->present($task->fresh(['assignees', 'subtasks.assignees'])), 201);
    }

    public function updateSubtask(Request $request, Subtask $subtask)
    {
        $task = $subtask->task;
        $this->ensureTaskMember($request->user(), $task);
        $data = $this->validateSubtask($request, $task, false);
        $assignees = $data['assignee_ids'] ?? null;
        unset($data['assignee_ids']);
        $subtask->update($data);
        if ($assignees !== null) $subtask->assignees()->sync($assignees);
        $this->syncCompletion($task->fresh());
        return response()->json($this->present($task->fresh(['assignees', 'subtasks.assignees'])));
    }

    public function destroySubtask(Request $request, Subtask $subtask)
    {
        $task = $subtask->task;
        $this->ensureTaskMember($request->user(), $task);
        $subtask->delete();
        $this->syncCompletion($task->fresh());
        return response()->json($this->present($task->fresh(['assignees', 'subtasks.assignees'])));
    }

    public function reorderSubtasks(Request $request, Task $task)
    {
        $this->ensureTaskMember($request->user(), $task);
        $data = $request->validate(['subtask_ids' => ['required', 'array'], 'subtask_ids.*' => ['integer']]);
        foreach ($data['subtask_ids'] as $position => $id) {
            $task->subtasks()->whereKey($id)->update(['position' => $position]);
        }
        return response()->json($this->present($task->fresh(['assignees', 'subtasks.assignees'])));
    }

    private function validateTask(Request $request, bool $creating): array
    {
        $rules = [
            'group_id' => [$creating ? 'required' : 'sometimes', 'integer', 'exists:groups,id'],
            'title' => [$creating ? 'required' : 'sometimes', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],
            'due_at' => ['sometimes', 'nullable', 'date'],
            'status' => ['sometimes', 'in:'.implode(',', self::STATUSES)],
            'assignee_ids' => ['sometimes', 'array'],
            'assignee_ids.*' => ['integer'],
        ];
        $data = $request->validate($rules);
        $groupId = $data['group_id'] ?? $request->route('task')?->group_id;
        if (array_key_exists('assignee_ids', $data)) $this->ensureUsersInGroup($groupId, $data['assignee_ids']);
        return $data;
    }

    private function validateSubtask(Request $request, Task $task, bool $creating = true): array
    {
        $data = $request->validate([
            'title' => [$creating ? 'required' : 'sometimes', 'string', 'max:255'],
            'description' => ['sometimes', 'nullable', 'string'],
            'due_at' => ['sometimes', 'nullable', 'date'],
            'status' => ['sometimes', 'in:'.implode(',', self::STATUSES)],
            'position' => ['sometimes', 'integer', 'min:0'],
            'assignee_ids' => ['sometimes', 'array'],
            'assignee_ids.*' => ['integer'],
        ]);
        if (array_key_exists('assignee_ids', $data)) $this->ensureUsersInGroup($task->group_id, $data['assignee_ids']);
        return $data;
    }

    private function syncCompletion(Task $task): void
    {
        $subtasks = $task->subtasks()->get();
        if ($subtasks->isEmpty()) return;
        $status = $subtasks->every(fn (Subtask $subtask) => $subtask->status === 'completed') ? 'completed' : ($task->status === 'cancelled' ? 'cancelled' : 'in_progress');
        if ($task->status !== 'cancelled' && $task->status !== $status) $task->update(['status' => $status]);
    }

    private function present(Task $task): array
    {
        $subtasks = $task->subtasks ?? collect();
        $completed = $subtasks->where('status', 'completed')->count();
        return array_merge($task->toArray(), [
            'progress' => $subtasks->count() ? (int) round(($completed / $subtasks->count()) * 100) : null,
            'completed_subtasks' => $completed,
            'total_subtasks' => $subtasks->count(),
        ]);
    }

    private function ensureUsersInGroup(int $groupId, array $userIds): void
    {
        $valid = User::whereHas('groups', fn ($query) => $query->where('groups.id', $groupId))->whereIn('id', $userIds)->count();
        if ($valid !== count(array_unique($userIds))) abort(422, 'Todos los responsables deben pertenecer al grupo.');
    }

    private function ensureGroupMember(User $user, int|string $groupId): void
    {
        if (!$user->groups()->where('groups.id', $groupId)->exists()) abort(404);
    }

    private function ensureTaskMember(User $user, Task $task): void
    {
        $this->ensureGroupMember($user, $task->group_id);
    }
}
